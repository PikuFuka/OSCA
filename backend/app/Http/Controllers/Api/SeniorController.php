<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Senior;
use App\Models\OscaIdVacancy;
use App\Models\FamilyMember;
use App\Models\SeniorDocument;
use App\Models\Request as SeniorRequest;
use App\Models\ActivityLog;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use App\Http\Requests\SeniorStoreRequest;
use App\Http\Requests\SeniorUpdateRequest;
use App\Http\Resources\ActivityLogResource;
use App\Http\Resources\RequestResource;
use App\Http\Resources\SeniorResource;
use App\Services\Senior\SeniorService;
use App\Services\Senior\DocumentService;
use App\Services\Senior\OscaIdVacancyService;

class SeniorController extends Controller
{
    private function applyValidOscaIdScope($query)
    {
        static $hasTrim = null;
        if ($hasTrim === null) {
            try {
                $hasTrim = \Illuminate\Support\Facades\Schema::hasColumn('seniors', 'osca_id_trim');
            } catch (\Throwable $e) {
                $hasTrim = false;
            }
        }
        if ($hasTrim) {
            return $query->whereNotNull('osca_id_trim')->where('osca_id_trim', '<>', '');
        }
        return $query->whereNotNull('osca_id')->whereRaw("TRIM(osca_id) <> ''");
    }

    private function hasFulltextIndex(): bool
    {
        static $hasFt = null;
        if ($hasFt !== null)
            return $hasFt;
        try {
            $hasFt = (bool) \Illuminate\Support\Facades\DB::selectOne(
                "SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'seniors' AND index_name = 'seniors_ft_name' LIMIT 1"
            );
        } catch (\Throwable $e) {
            $hasFt = false;
        }
        return $hasFt;
    }

    private function applySeniorSearch($query, string $search): void
    {
        $search = trim($search);
        if ($search === '') {
            return;
        }

        $terms = preg_split('/\s+/', $search) ?: [];
        $terms = array_values(array_filter($terms, fn($t) => $t !== ''));

        $query->where(function ($q) use ($search, $terms) {
            $q->where('osca_id', 'like', "%{$search}%")
                ->orWhere('barangay', 'like', "%{$search}%");

            if ($terms === [])
                return;

            // Use FULLTEXT for name search when available, but retain the LIKE
            // fallback for extension names, non-name fields, and short tokens.
            if ($this->hasFulltextIndex() && count($terms) <= 5) {
                $boolean = implode(' ', array_map(function ($t) {
                    $clean = preg_replace('/[^\p{L}\p{N}]/u', '', $t);
                    if ($clean === '' || mb_strlen($clean) < 2)
                        return '';
                    return '+' . $clean . '*';
                }, $terms));
                $boolean = trim($boolean);
                if ($boolean !== '' && $boolean !== '+' && $boolean !== '+*') {
                    $q->orWhereRaw("MATCH(first_name, middle_name, last_name) AGAINST(? IN BOOLEAN MODE)", [$boolean]);
                }
            }

            $searchableColumns = [
                'first_name',
                'middle_name',
                'last_name',
                'extension_name',
                'barangay',
            ];

            // LIKE fallback also supports short terms and fields outside FULLTEXT.
            $q->orWhere(function ($nameQuery) use ($terms, $searchableColumns) {
                foreach ($terms as $term) {
                    $nameQuery->where(function ($termQuery) use ($term, $searchableColumns) {
                        foreach ($searchableColumns as $column) {
                            $termQuery->orWhere($column, 'like', "%{$term}%");
                        }
                    });
                }
            });
        });
    }

    private function findSeniorByIdentifier($identifier): Senior
    {
        $senior = $this->applyValidOscaIdScope(Senior::query())
            ->where('osca_id', (string) $identifier)
            ->first();

        if (!$senior && is_numeric($identifier)) {
            $senior = Senior::find($identifier);
        }

        if (!$senior) {
            abort(404, 'Senior not found.');
        }

        return $senior;
    }

    /**
     * Get all seniors with optional filtering — optimized for fast search
     */
    public function barangays()
    {
        $barangays = Senior::query()
            ->whereNotNull('barangay')
            ->whereRaw("TRIM(barangay) <> ''")
            ->distinct()
            ->orderBy('barangay')
            ->pluck('barangay')
            ->map(fn($barangay) => trim((string) $barangay))
            ->filter()
            ->unique()
            ->values();

        return response()->json(['data' => $barangays]);
    }

    public function index(Request $request)
    {
        $search = trim((string) $request->get('search', ''));
        $hasSearch = $search !== '';
        $barangay = $request->get('barangay');
        $status = $request->get('status');
        $minAge = $request->get('min_age');
        $maxAge = $request->get('max_age');
        $category = $request->get('category');
        $centenarians = $request->boolean('centenarians');
        $page = (int) $request->get('page', 1);
        $perPageRaw = $request->get('per_page', 15);
        $sortBy = $request->get('sort', 'last_name');
        $sortOrder = $request->get('order', 'asc');
        $allowedSortColumns = ['last_name', 'first_name', 'created_at', 'updated_at', 'barangay', 'status', 'age'];
        if (!in_array($sortBy, $allowedSortColumns))
            $sortBy = 'last_name';
        $sortOrder = strtolower($sortOrder) === 'desc' ? 'desc' : 'asc';

        // Fast-path: cache paginated search results for 45s (file cache, offline-friendly)
        $cacheVersion = Cache::get('seniors:cache_version', 1);
        $cacheKey = sprintf(
            'seniors:index:v%s:%s:%s:%s:%s:%s:%s:%s:%s:%s:%s:%s',
            $cacheVersion,
            $hasSearch ? md5($search) : 'nosearch',
            $barangay ?? 'all',
            $status ?? ($request->has('status') ? $status : 'default-active'),
            $minAge ?? 'nomin',
            $maxAge ?? 'nomax',
            $category ?? 'allcat',
            $centenarians ? 'cents' : 'allcents',
            $perPageRaw,
            $sortBy,
            $sortOrder,
            $page
        );
        $shouldCache = $hasSearch || $request->has('barangay') || $request->has('page') || $request->has('min_age') || $request->has('max_age') || $request->has('category') || $centenarians;

        $exec = function () use ($request, $search, $hasSearch, $barangay, $status, $minAge, $maxAge, $category, $centenarians, $perPageRaw, $sortBy, $sortOrder) {
            $query = Senior::withCount('familyMembers')
                ->select(['id', 'osca_id', 'first_name', 'middle_name', 'last_name', 'extension_name', 'date_of_birth', 'age', 'place_of_birth', 'sex', 'mothers_maiden_name', 'pension_status', 'barangay', 'street_address', 'contact_number', 'emergency_name', 'emergency_contact', 'rrn', 'national_id', 'community_tax_number', 'issued_on', 'issued_at', 'profile_photo_path', 'id_config', 'status', 'created_at', 'updated_at']);

            if (!$request->has('status')) {
                $query->whereIn('status', ['Active', 'active', 'approved', 'Approved']);
            } elseif ($status && $status !== 'All') {
                $query->where('status', $status);
            }

            if ($hasSearch) {
                $this->applySeniorSearch($query, $search);
            }

            if ($centenarians) {
                $query->centenarians();
            }

            if ($barangay && $barangay !== 'All Barangays') {
                $barangay = trim((string) $barangay);
                $candidates = [$barangay];

                // Tolerate mojibake from past encoding mismatches (e.g. "Biñan"
                // stored as "BiÃ±an"), so filters still match legacy records.
                $toLatin1 = @mb_convert_encoding($barangay, 'ISO-8859-1', 'UTF-8');
                if (is_string($toLatin1) && $toLatin1 !== '' && $toLatin1 !== $barangay) {
                    $candidates[] = $toLatin1;
                }
                $toUtf8 = @mb_convert_encoding($barangay, 'UTF-8', 'ISO-8859-1');
                if (is_string($toUtf8) && $toUtf8 !== '' && $toUtf8 !== $barangay) {
                    $candidates[] = $toUtf8;
                }

                $candidates = array_values(array_unique(array_filter($candidates, fn($v) => $v !== '')));
                $query->whereIn('barangay', $candidates);
            }

            // Filter by age derived from DOB so results stay correct even if the
            // stored age column is stale. The 1900-01-01 placeholder falls back
            // to the stored age, capped at a plausible human lifespan.
            $today = \Illuminate\Support\Carbon::today();
            if (is_numeric($minAge) && (int) $minAge >= 0) {
                $min = (int) $minAge;
                $bornOnOrBefore = $today->copy()->subYears($min)->toDateString();
                $query->where(function ($ageQuery) use ($bornOnOrBefore, $min) {
                    $ageQuery->where(function ($realDob) use ($bornOnOrBefore) {
                        $realDob->whereDate('date_of_birth', '>', Senior::PLACEHOLDER_DATE_OF_BIRTH)
                            ->whereDate('date_of_birth', '<=', $bornOnOrBefore);
                    })->orWhere(function ($fallback) use ($min) {
                        $fallback->where(function ($unknownDob) {
                            $unknownDob->whereNull('date_of_birth')
                                ->orWhereDate('date_of_birth', Senior::PLACEHOLDER_DATE_OF_BIRTH);
                        })->whereBetween('age', [$min, Senior::MAX_VERIFIED_HUMAN_AGE]);
                    });
                });
            }

            if (is_numeric($maxAge) && (int) $maxAge >= 0) {
                $max = (int) $maxAge;
                $bornAfter = $today->copy()->subYears($max + 1)->toDateString();
                $query->where(function ($ageQuery) use ($bornAfter, $max) {
                    $ageQuery->where(function ($realDob) use ($bornAfter) {
                        $realDob->whereDate('date_of_birth', '>', Senior::PLACEHOLDER_DATE_OF_BIRTH)
                            ->whereDate('date_of_birth', '>', $bornAfter);
                    })->orWhere(function ($fallback) use ($max) {
                        $fallback->where(function ($unknownDob) {
                            $unknownDob->whereNull('date_of_birth')
                                ->orWhereDate('date_of_birth', Senior::PLACEHOLDER_DATE_OF_BIRTH);
                        })->where('age', '<=', $max);
                    });
                });
            }

            if ($category && $category !== 'All Categories') {
                $query->where(function ($q) use ($category) {
                    $lower = strtolower(trim((string) $category));
                    if ($lower === 'national') {
                        $q->whereRaw('LOWER(pension_status) LIKE ?', ['%national%']);
                    } elseif ($lower === 'local') {
                        $q->whereRaw('LOWER(pension_status) LIKE ?', ['%local%']);
                    } elseif ($lower === 'pensioner') {
                        $q->whereRaw('LOWER(pension_status) LIKE ?', ['%pensioner%'])
                            ->whereRaw('LOWER(pension_status) NOT LIKE ?', ['%social%']);
                    } elseif ($lower === 'indigent') {
                        $q->whereRaw('LOWER(pension_status) LIKE ?', ['%indigent%']);
                    } elseif ($lower === 'none') {
                        $q->where('pension_status', 'None')->orWhereNull('pension_status');
                    } else {
                        $q->where('pension_status', $category);
                    }
                });
            }

            if ((int) $perPageRaw == -1) {
                // Allow full export for Accounts/BatchPrint — select is limited to 23 columns so 5k+ rows is ~2MB
                $seniors = $query->orderBy($sortBy, $sortOrder)->get();
                $transformed = $seniors->map(fn($s) => $this->transformSenior($s));
                return response()->json(['data' => $transformed, 'total' => $transformed->count()]);
            }

            $perPage = min((int) $perPageRaw, 100);
            $seniors = $query->orderBy($sortBy, $sortOrder)->paginate($perPage);
            // Modular: use Resource instead of inline transformSenior (legacy kept for reference)
            return \App\Http\Resources\SeniorResource::collection($seniors);
        };

        if ($shouldCache) {
            $cached = Cache::remember($cacheKey, now()->addSeconds(45), $exec);
            return $cached;
        }

        return $exec();
    }

    /**
     * Helper to transform senior model to frontend format
     */
    private function transformSenior($senior)
    {
        $age = $senior->resolvedAge();

        return [
            'id' => $senior->osca_id ?? (string) $senior->id,
            'recordId' => $senior->id,
            'oscaId' => $senior->osca_id,
            'formerOscaId' => $senior->former_osca_id,
            'name' => $senior->full_name,
            'age' => $age,
            'isCentenarian' => $senior->isCentenarian(),
            'gender' => $senior->sex,
            'status' => in_array($senior->status, ['deceased', 'Deceased']) ? 'Deceased' : (in_array($senior->status, ['approved', 'Active']) ? 'Active' : $senior->status),
            'joinedDate' => $senior->created_at?->format('M d, Y') ?? 'N/A',
            'pensionStatus' => $senior->pension_status,
            'barangay' => $senior->barangay,
            'idConfig' => $senior->id_config,
            'idPhoto' => $senior->profile_photo_path ? '/api/storage/profiles/' . basename($senior->profile_photo_path) : null,
            'dateOfBirth' => $senior->date_of_birth?->format('Y-m-d'),
            'firstName' => $senior->first_name,
            'middleName' => $senior->middle_name,
            'lastName' => $senior->last_name,
            'extensionName' => $senior->extension_name,
            'placeOfBirth' => $senior->place_of_birth,
            'mothersMaidenName' => $senior->mothers_maiden_name,
            'streetAddress' => $senior->street_address,
            'contactNumber' => $senior->contact_number,
            'emergencyName' => $senior->emergency_name,
            'emergencyContact' => $senior->emergency_contact,
            'rrn' => $senior->rrn,
            'nationalId' => $senior->national_id,
            'communityTaxNumber' => $senior->community_tax_number,
            'issuedOn' => $senior->issued_on ? ($senior->issued_on instanceof \Carbon\CarbonInterface ? $senior->issued_on->format('Y-m-d') : substr((string) $senior->issued_on, 0, 10)) : null,
            'issuedAt' => $senior->issued_at,
            'familyMembersCount' => $senior->family_members_count ?? 0,
            'updatedAt' => $senior->updated_at?->format('M d, Y h:i A') ?? null,
        ];
    }

    /**
     * Get all deleted seniors
     */
    public function deleted(Request $request)
    {
        $query = Senior::onlyTrashed();

        if ($request->has('search')) {
            $this->applySeniorSearch($query, (string) $request->search);
        }

        $seniors = $query->orderBy('deleted_at', 'desc')->get();
        $transformed = $seniors->map(function ($senior) {
            $data = $this->transformSenior($senior);
            $data['deleted_at'] = $senior->deleted_at->format('M d, Y H:i');
            return $data;
        });

        return response()->json(['data' => $transformed]);
    }

    /**
     * Get all deceased seniors (mortality records), including members whose
     * OSCA ID was released for reuse and whose live status may have changed.
     */
    public function deceased(Request $request)
    {
        $query = Senior::query()
            ->where(function ($q) {
                $q->where('status', 'Deceased')
                    ->orWhereHas('vacancyRecord', fn($v) => $v->where('reason', OscaIdVacancy::REASON_DECEASED));
            });

        if ($request->has('search')) {
            $this->applySeniorSearch($query, (string) $request->search);
        }

        $seniors = $query->orderBy('updated_at', 'desc')->get();
        $transformed = $seniors->map(function ($senior) {
            $data = $this->transformSenior($senior);
            // These are mortality records even if their live status was changed
            // (e.g. reverted/un-deceased while the ID is held in the vacancy pool).
            $data['status'] = 'Deceased';
            $data['isMortalityRecord'] = true;
            return $data;
        });

        return response()->json(['data' => $transformed]);
    }

    /**
     * Restore a deleted senior
     */
    public function restore($id)
    {
        $senior = Senior::onlyTrashed()->findOrFail($id);
        $vacancyService = app(OscaIdVacancyService::class);

        DB::transaction(function () use ($senior, $vacancyService) {
            // A released ID is returned when nobody has claimed it yet.
            $reclaimed = $senior->osca_id ? false : $vacancyService->reclaim($senior);

            $senior->restore();

            if (!$senior->osca_id) {
                $senior->update(['status' => 'Pending']);
            } elseif ($reclaimed) {
                $senior->update(['status' => 'Active']);
            }
        });

        ActivityLog::create([
            'user_id' => auth()->id(),
            'action' => 'RESTORED_SENIOR',
            'target_type' => 'Senior',
            'target_id' => $senior->id,
            'details' => ['osca_id' => $senior->displayOscaId(), 'name' => $senior->full_name]
        ]);

        return response()->json(['message' => 'Senior restored successfully', 'senior' => $this->transformSenior($senior)]);
    }

    /**
     * Get the next available OSCA ID
     */
    public function getNextId()
    {
        // OSCA ID is now assigned by admin during approval
        return response()->json([
            'message' => 'OSCA ID is assigned by admin during approval.',
        ]);
    }

    /**
     * Get a single senior by ID.
     * Senior-citizen tokens may only view their OWN record.
     */
    public function show(Request $request, $id)
    {
        $actor = $request->user();
        if ($actor instanceof Senior && $actor->osca_id !== (string) $id) {
            abort(403, 'Forbidden.');
        }

        $senior = Senior::with([
            'familyMembers',
            'documents' => function ($query) {
                $query->select(['id', 'senior_id', 'document_type', 'file_path', 'file_name', 'mime_type', 'file_size']);
            }
        ])
            ->whereNotNull('osca_id')
            ->whereRaw("TRIM(osca_id) <> ''")
            ->where('osca_id', $id)
            ->firstOrFail();

        $age = $senior->resolvedAge();

        return response()->json([
            'id' => $senior->osca_id ?? (string) $senior->id,
            'recordId' => $senior->id,
            'oscaId' => $senior->osca_id,
            'formerOscaId' => $senior->former_osca_id,
            'firstName' => $senior->first_name,
            'middleName' => $senior->middle_name,
            'lastName' => $senior->last_name,
            'extensionName' => $senior->extension_name,
            'name' => $senior->full_name,
            'dateOfBirth' => $senior->date_of_birth->format('Y-m-d'),
            'age' => $age,
            'isCentenarian' => $senior->isCentenarian(),
            'placeOfBirth' => $senior->place_of_birth,
            'sex' => $senior->sex,
            'mothersMaidenName' => $senior->mothers_maiden_name,
            'pensionStatus' => $senior->pension_status,
            'barangay' => $senior->barangay,
            'streetAddress' => $senior->street_address,
            'contactNumber' => $senior->contact_number,
            'emergencyName' => $senior->emergency_name,
            'emergencyContact' => $senior->emergency_contact,
            'rrn' => $senior->rrn,
            'nationalId' => $senior->national_id,
            'communityTaxNumber' => $senior->community_tax_number,
            'issuedOn' => $senior->issued_on?->format('Y-m-d'),
            'issuedAt' => $senior->issued_at,
            'status' => $senior->status,
            'familyMembersCount' => $senior->familyMembers->count(),
            'joinedDate' => $senior->created_at->format('M d, Y'),
            'idConfig' => $senior->id_config,
            'idPhoto' => $senior->profile_photo_path ? '/api/storage/profiles/' . basename($senior->profile_photo_path) : null,
            'familyMembers' => $senior->familyMembers,
            'documents' => $senior->documents->map(function ($doc) use ($senior) {
                return [
                    'id' => $doc->id,
                    'type' => $doc->document_type,
                    'fileName' => $doc->file_name,
                    'mimeType' => $doc->mime_type,
                    'url' => "/api/seniors/{$senior->osca_id}/documents/{$doc->id}",
                ];
            }),
        ]);
    }

    /**
     * Get profile photo. Authentication is required (route-level
     * auth:sanctum, Bearer header or legacy ?token= for <img> tags).
     * Senior-citizen tokens may only fetch their OWN photo; the filename
     * is strictly validated so no path outside profile_photos is reachable.
     */
    public function getProfilePhoto(Request $request, $filename)
    {
        // Explicit 401 (instead of the default login redirect) so API and
        // <img> clients get a machine-readable unauthenticated response.
        if (!auth('sanctum')->check() && !auth()->check()) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $filename = basename((string) $filename);
        if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*\.(png|jpe?g|webp|gif)$/i', $filename)) {
            abort(404);
        }

        $actor = $request->user();
        if ($actor instanceof Senior) {
            $own = $actor->profile_photo_path ? basename($actor->profile_photo_path) : null;
            if ($own === null || !hash_equals($own, $filename)) {
                abort(403, 'Forbidden.');
            }
        }

        $path = storage_path('app/public/profile_photos/' . $filename);

        if (!file_exists($path)) {
            abort(404);
        }

        $lastModified = filemtime($path);
        $etag = md5($filename . $lastModified);

        // Return 304 Not Modified if the client already has the current version
        if (
            request()->header('If-None-Match') === $etag ||
            (request()->header('If-Modified-Since') && strtotime(request()->header('If-Modified-Since')) >= $lastModified)
        ) {
            return response('', 304);
        }

        return response()->file($path, [
            'Cache-Control' => 'public, max-age=86400, immutable',
            'ETag' => $etag,
            'Last-Modified' => gmdate('D, d M Y H:i:s', $lastModified) . ' GMT',
        ]);
    }

    /**
     * Create a new senior (registration) — thin controller, logic in SeniorService
     */
    public function store(SeniorStoreRequest $request, SeniorService $service)
    {
        try {
            $senior = $service->register($request->validated(), $request, $request->user());
            return response()->json([
                'success' => true,
                'message' => 'Senior registered successfully. OSCA ID will be assigned upon approval.',
                'senior' => new SeniorResource($senior),
            ], 201);
        } catch (\Illuminate\Http\Exceptions\HttpResponseException $e) {
            throw $e;
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Registration failed: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Update a senior — thin controller via FormRequest + Service + Resource
     */
    public function update(SeniorUpdateRequest $request, $id, SeniorService $service)
    {
        $senior = $this->findSeniorByIdentifier($id);
        $updated = $service->updateSenior($senior, $request->validated(), $request->user());

        if ($request->user()) {
            $user = $request->user();
            $isUser = $user instanceof \App\Models\User;
            $changedFields = collect($updated->getChanges())
                ->except(['updated_at'])
                ->keys()
                ->values()
                ->all();
            ActivityLog::create([
                'user_id' => $isUser ? $user->id : null,
                'action' => 'UPDATED_SENIOR',
                'target_type' => 'Senior',
                'target_id' => $updated->id,
                'details' => array_merge($request->validated(), ['changed_fields' => $changedFields]),
                'ip_address' => $request->ip(),
            ]);
        }

        if (Cache::has('seniors:cache_version')) {
            Cache::increment('seniors:cache_version');
        } else {
            Cache::forever('seniors:cache_version', 2);
        }

        return response()->json([
            'success' => true,
            'message' => 'Senior updated successfully',
            'senior' => new SeniorResource($updated),
        ]);
    }

    /**
     * Get a member's audit history: profile updates, ID requests, prints,
     * request approvals/rejections, and other lifecycle events.
     */
    public function history(Request $request, $id)
    {
        $senior = $this->findSeniorByIdentifier($id);
        $perPage = min(max((int) $request->get('per_page', 100), 1), 200);

        $requestIds = SeniorRequest::where('senior_id', $senior->id)->pluck('id');

        // Only member-facing events belong in this log. Authentication and
        // other system activity (login/logout) are intentionally excluded.
        $memberActions = [
            'REGISTERED_SENIOR',
            'UPDATED_SENIOR',
            'REQUESTED_NEW_ID',
            'PRINTED_ID',
            'SUBMITTED_UPDATE_REQUEST',
            'APPROVED_REQUEST',
            'REJECTED_REQUEST',
            'MARKED_DECEASED',
            'REVERTED_DECEASED',
            'DELETED_SENIOR',
            'RESTORED_SENIOR',
        ];

        $logs = ActivityLog::with('user')
            ->whereIn('action', $memberActions)
            ->where(function ($query) use ($senior, $requestIds) {
                $query->where(function ($memberLogs) use ($senior) {
                    $memberLogs->where('target_type', 'Senior')
                        ->where('target_id', $senior->id);
                });

                if ($requestIds->isNotEmpty()) {
                    $query->orWhere(function ($requestLogs) use ($requestIds) {
                        $requestLogs->where('target_type', 'Request')
                            ->whereIn('target_id', $requestIds);
                    });
                }
            })
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit($perPage)
            ->get();

        return ActivityLogResource::collection($logs);
    }

    /**
     * Record a senior's request for a replacement ID and its reason.
     */
    public function requestNewId(Request $request, $id)
    {
        $senior = $this->findSeniorByIdentifier($id);

        $validated = $request->validate([
            'reason' => 'required|string|in:Lost ID,Damaged ID,Others',
            'notes' => 'nullable|string|max:500',
        ]);

        $alreadyPending = SeniorRequest::where('senior_id', $senior->id)
            ->where('type', 'ID Replacement')
            ->where('status', 'Pending')
            ->exists();

        if ($alreadyPending) {
            return response()->json([
                'success' => false,
                'message' => 'An ID replacement request is already pending for this member.',
            ], 422);
        }

        $seniorRequest = SeniorRequest::create([
            'senior_id' => $senior->id,
            'type' => 'ID Replacement',
            'status' => 'Pending',
            'reason' => $validated['reason'],
            'pending_data' => [
                'reason' => $validated['reason'],
                'notes' => $validated['notes'] ?? null,
            ],
        ]);

        $actor = $request->user();
        ActivityLog::create([
            'user_id' => $actor instanceof \App\Models\User ? $actor->id : null,
            'action' => 'REQUESTED_NEW_ID',
            'target_type' => 'Senior',
            'target_id' => $senior->id,
            'details' => [
                'osca_id' => $senior->osca_id,
                'name' => $senior->full_name,
                'reason' => $validated['reason'],
                'notes' => $validated['notes'] ?? null,
                'request_id' => $seniorRequest->id,
            ],
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'ID replacement request recorded.',
            'request' => new RequestResource($seniorRequest->load('senior')),
        ], 201);
    }

    /**
     * Delete a senior
     */
    public function destroy(Request $request, $id)
    {
        // Mutations use the internal record id, never the reusable OSCA ID.
        $senior = Senior::findOrFail($id);
        $originalOscaId = $senior->osca_id;
        $holderName = $senior->full_name;

        DB::transaction(function () use ($senior) {
            app(OscaIdVacancyService::class)->vacate($senior, OscaIdVacancy::REASON_DELETED);
            $senior->delete();
        });

        if ($request->user()) {
            $user = $request->user();
            $isUser = $user instanceof \App\Models\User;

            ActivityLog::create([
                'user_id' => $isUser ? $user->id : null,
                'action' => 'DELETED_SENIOR',
                'target_type' => 'Senior',
                'target_id' => $senior->id,
                'details' => ['osca_id' => $originalOscaId, 'name' => $holderName],
                'ip_address' => $request->ip(),
            ]);
        }

        // We are using SoftDeletes, so we don't delete the profile photo from storage.
        // if ($senior->profile_photo_path) {
        //     \Illuminate\Support\Facades\Storage::disk('public')->delete($senior->profile_photo_path);
        // }

        return response()->json([
            'success' => true,
            'message' => 'Senior deleted successfully',
        ]);
    }

    /**
     * Mark senior as deceased
     */
    public function markDeceased(Request $request, $id)
    {
        $senior = Senior::findOrFail($id);
        $originalOscaId = $senior->osca_id;
        $holderName = $senior->full_name;

        DB::transaction(function () use ($senior) {
            app(OscaIdVacancyService::class)->vacate($senior, OscaIdVacancy::REASON_DECEASED);
            $senior->update(['status' => 'Deceased']);
        });

        if ($request->user()) {
            $user = $request->user();
            $isUser = $user instanceof \App\Models\User;

            ActivityLog::create([
                'user_id' => $isUser ? $user->id : null,
                'action' => 'MARKED_DECEASED',
                'target_type' => 'Senior',
                'target_id' => $senior->id,
                'details' => ['osca_id' => $originalOscaId, 'name' => $holderName],
                'ip_address' => $request->ip(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Senior marked as deceased',
        ]);
    }

    /**
     * Revert deceased status to Active
     */
    public function unDeceased(Request $request, $id)
    {
        $senior = Senior::findOrFail($id);
        $vacancyService = app(OscaIdVacancyService::class);

        DB::transaction(function () use ($senior, $vacancyService) {
            // A released ID is returned when nobody has claimed it yet.
            if (!$senior->osca_id) {
                $vacancyService->reclaim($senior);
            }

            $senior->update(['status' => $senior->osca_id ? 'Active' : 'Pending']);
        });

        if ($request->user()) {
            $user = $request->user();
            $isUser = $user instanceof \App\Models\User;

            ActivityLog::create([
                'user_id' => $isUser ? $user->id : null,
                'action' => 'REVERTED_DECEASED',
                'target_type' => 'Senior',
                'target_id' => $senior->id,
                'details' => ['osca_id' => $senior->displayOscaId(), 'name' => $senior->full_name],
                'ip_address' => $request->ip(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => $senior->osca_id
                ? 'Senior record reverted to Active status'
                : 'Senior record reverted, but the old OSCA ID was already reassigned. Assign a new ID.',
        ]);
    }

    /**
     * Upload document for a senior
     */
    public function uploadDocument(Request $request, $id)
    {
        $senior = $this->findSeniorByIdentifier($id);

        $request->validate([
            'document' => 'required|file|max:10240', // 10MB max
            'documentType' => 'required|string|in:birthCert,cedula,brgyCert,idPicture',
        ]);

        try {
            $file = $request->file('document');
            $binary = file_get_contents($file->getRealPath());
            $fileName = $file->getClientOriginalName();
            $safeName = Str::slug(pathinfo($fileName, PATHINFO_FILENAME)) ?: 'document';
            $ext = pathinfo($fileName, PATHINFO_EXTENSION) ?: 'bin';
            $docFileName = $safeName . '.' . $ext;
            $filePath = "documents/{$senior->id}/" . time() . "_{$request->documentType}_{$docFileName}";

            // Clean up previous document's filesystem file if replacing
            $existing = SeniorDocument::where('senior_id', $senior->id)->where('document_type', $request->documentType)->first();
            if ($existing && $existing->file_path) {
                Storage::disk('local')->delete($existing->file_path);
            }

            Storage::disk('local')->put($filePath, $binary);

            SeniorDocument::updateOrCreate(
                ['senior_id' => $senior->id, 'document_type' => $request->documentType],
                [
                    // Empty string (not null): bytes live on disk (file_path).
                    'file_content' => '',
                    'file_path' => $filePath,
                    'file_name' => $fileName,
                    'mime_type' => $file->getMimeType(),
                    'file_size' => $file->getSize(),
                ]
            );

            $path = null;
            if ($request->documentType === 'idPicture') {
                // Delete old photo if it exists
                if ($senior->profile_photo_path) {
                    Storage::disk('public')->delete($senior->profile_photo_path);
                }

                $path = $file->store('profile_photos', 'public');
                $senior->update(['profile_photo_path' => $path]);
            }

            return response()->json([
                'success' => true,
                'message' => 'Document uploaded successfully',
                'path' => $request->documentType === 'idPicture' ? '/api/storage/profiles/' . basename($path) : null,
            ]);

        } catch (\Illuminate\Database\QueryException $e) {
            // Log database error (stripped of binary/bindings) to prevent JSON encoding crashes
            \Log::error("Database error during document upload: " . $e->getMessage());

            // Check for max_allowed_packet error
            if (str_contains($e->getMessage(), 'packet') || str_contains($e->getMessage(), 'too large')) {
                return response()->json(['success' => false, 'message' => 'File too large for database setting (max_allowed_packet). Try a smaller file.'], 413);
            }
            return response()->json(['success' => false, 'message' => 'Database error while saving document.'], 500);

        } catch (\Exception $e) {
            \Log::error("Document upload failed: " . $e->getMessage());
            return response()->json(['success' => false, 'message' => 'Upload failed: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Upload or update profile photo (supports file or base64)
     */
    public function updatePhoto(Request $request, $id)
    {
        $senior = Senior::where('osca_id', $id)->firstOrFail();

        $request->validate([
            'photo' => 'required|string', // base64
        ]);

        try {
            $photoData = $request->photo;
            $image = null;
            $path = null;

            if (str_starts_with($photoData, 'data:image')) {
                // Handle Base64
                $imageParts = explode(";base64,", $photoData);
                if (count($imageParts) !== 2 || $imageParts[1] === '') {
                    return response()->json(['success' => false, 'message' => 'Invalid photo format'], 422);
                }
                $image = str_replace(' ', '+', $imageParts[1]);
                $binaryImage = base64_decode($image, true);
                if ($binaryImage === false || $binaryImage === '') {
                    return response()->json(['success' => false, 'message' => 'Invalid photo data. Please try again.'], 422);
                }

                // Sniff the real image type (uploads may be JPEG/WebP despite the .png habit)
                $sniffed = (new \finfo(FILEINFO_MIME_TYPE))->buffer($binaryImage) ?: 'image/png';
                $allowed = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'];
                if (!isset($allowed[$sniffed])) {
                    return response()->json(['success' => false, 'message' => 'Invalid photo format. Only PNG, JPEG, WebP or GIF images are accepted.'], 422);
                }
                $filename = 'profile_' . $senior->osca_id . '_' . time() . '.' . $allowed[$sniffed];
                $mime = $sniffed;

                // Write-then-delete: the new file must exist on disk BEFORE the old
                // one is removed, so a storage failure can never orphan the record.
                \Illuminate\Support\Facades\Storage::disk('public')->put('profile_photos/' . $filename, $binaryImage);
                $path = 'profile_photos/' . $filename;
            } else {
                return response()->json(['success' => false, 'message' => 'Invalid photo format'], 422);
            }

            $oldPath = $senior->profile_photo_path;
            $senior->update(['profile_photo_path' => $path]);

            // Old file is removed only after the new path is persisted.
            if ($oldPath && $oldPath !== $path) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($oldPath);
            }

            // Also save to documents as idPicture — filesystem first
            $docFilePath = "documents/{$senior->id}/" . time() . "_idPicture_{$filename}";
            // Remove previous file if replacing
            $prev = SeniorDocument::where('senior_id', $senior->id)->where('document_type', 'idPicture')->first();
            if ($prev && $prev->file_path) {
                Storage::disk('local')->delete($prev->file_path);
            }
            Storage::disk('local')->put($docFilePath, $binaryImage);

            SeniorDocument::updateOrCreate(
                ['senior_id' => $senior->id, 'document_type' => 'idPicture'],
                [
                    // Empty string (not null): the bytes live on disk (file_path).
                    // Stays valid on NOT NULL schemas that predate the nullable migration.
                    'file_content' => '',
                    'file_path' => $docFilePath,
                    'file_name' => $filename,
                    'mime_type' => $mime,
                    'file_size' => strlen($binaryImage),
                ]
            );

            return response()->json([
                'success' => true,
                'message' => 'Profile photo updated successfully',
                'path' => $path,
                'url' => '/api/storage/profiles/' . $filename
            ]);

        } catch (\Illuminate\Database\QueryException $e) {
            \Log::error("Database error updating photo: " . $e->getMessage());

            if (str_contains($e->getMessage(), 'packet') || str_contains($e->getMessage(), 'too large')) {
                return response()->json(['success' => false, 'message' => 'Image too large for database. Try a smaller one.'], 413);
            }
            return response()->json(['success' => false, 'message' => 'Database error while saving photo.'], 500);

        } catch (\Exception $e) {
            \Log::error("Photo update failed: " . $e->getMessage());
            return response()->json(['success' => false, 'message' => 'Update failed: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Remove a senior's profile photo (file + DB path + idPicture document copy).
     * Idempotent: succeeds even when there is no photo to remove.
     */
    public function deletePhoto(Request $request, $id)
    {
        $senior = Senior::where('osca_id', $id)->firstOrFail();

        if ($senior->profile_photo_path) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($senior->profile_photo_path);
            $senior->update(['profile_photo_path' => null]);
        }

        $idPicture = SeniorDocument::where('senior_id', $senior->id)
            ->where('document_type', 'idPicture')
            ->first();
        if ($idPicture) {
            $idPicture->delete(); // deleting hook removes the document file copy
        }

        return response()->json([
            'success' => true,
            'message' => 'Profile photo removed successfully.',
        ]);
    }

    /**
     * Get document content
     */
    public function getDocument(Request $request, $seniorId, $documentId)
    {
        // Optional manual token check if middleware didn't catch it
        // This helps when opening in a new tab via ?token=
        if (!auth('sanctum')->check() && $request->has('token')) {
            $token = \Laravel\Sanctum\PersonalAccessToken::findToken($request->query('token'));
            if ($token && $token->tokenable) {
                // Manually authenticate the user for this request
                auth()->setUser($token->tokenable);
                $request->setUserResolver(fn() => $token->tokenable);
            }
        }

        if (!auth('sanctum')->check() && !auth()->check()) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $senior = $this->findSeniorByIdentifier($seniorId);

        // Senior-citizen tokens may only open their OWN documents.
        $actor = $request->user() ?? auth()->user();
        if ($actor instanceof Senior && $senior->id !== $actor->id) {
            abort(403, 'Forbidden.');
        }

        $document = SeniorDocument::where('id', $documentId)
            ->where('senior_id', $senior->id)
            ->firstOrFail();

        $binary = $document->getFileBinary();
        if ($binary === null) {
            abort(404, 'Document file not found.');
        }

        return response($binary)
            ->header('Content-Type', $document->mime_type)
            ->header('Content-Disposition', 'inline; filename="' . $document->file_name . '"');
    }

    /**
     * Delete a document
     */
    public function deleteDocument($seniorId, $documentId)
    {
        $senior = $this->findSeniorByIdentifier($seniorId);

        $document = SeniorDocument::where('id', $documentId)
            ->where('senior_id', $senior->id)
            ->firstOrFail();

        // If it's an idPicture, we might want to also clear the profile_photo_path
        if ($document->document_type === 'idPicture') {
            if ($senior && $senior->profile_photo_path) {
                Storage::disk('public')->delete($senior->profile_photo_path);
                $senior->update(['profile_photo_path' => null]);
            }
        }

        if ($document->file_path) {
            Storage::disk('local')->delete($document->file_path);
        }

        $document->delete();

        return response()->json([
            'success' => true,
            'message' => 'Document deleted successfully',
        ]);
    }

    /**
     * Get dashboard statistics
     */
    public function statistics(Request $request, \App\Services\Senior\StatisticsService $statsService)
    {
        $barangay = $request->query('barangay');
        $year = $request->query('year');
        // Delegated to modular service — controller is now thin (see app/Services/Senior/StatisticsService.php)
        $stats = $statsService->get($barangay, $year);
        return response()->json($stats);
    }

    // Legacy inline implementation kept for reference — now in StatisticsService
    private function legacyStatistics(Request $request)
    {
        $barangay = $request->query('barangay');
        $year = $request->query('year');

        $cacheKey = sprintf(
            'dashboard_stats:%s:%s',
            $barangay && $barangay !== 'All Barangays' ? $barangay : 'all-barangays',
            $year && $year !== 'All Years' ? $year : 'all-years'
        );

        $stats = Cache::remember($cacheKey, now()->addSeconds(30), function () use ($barangay, $year) {
            $isAllYears = !$year || $year === 'All Years';

            // Base query for the WHOLE TOWN or selected BARANGAY
            $populationQuery = Senior::query();

            // Growth query for registrations (for charts)
            $growthQuery = Senior::query();

            if (!$isAllYears) {
                $endOfYear = "$year-12-31 23:59:59";
                $populationQuery->where(function ($q) use ($endOfYear) {
                    $q->where('created_at', '<=', $endOfYear)->orWhereNull('created_at');
                });
                $growthQuery->whereYear('created_at', $year);
            }

            if ($barangay && $barangay !== 'All Barangays') {
                $populationQuery->where('barangay', $barangay);
                $growthQuery->where('barangay', $barangay);
            }

            $monthlyStats = [];
            for ($m = 1; $m <= 12; $m++) {
                $monthName = date('M', mktime(0, 0, 0, $m, 1));

                $baseForMonth = (clone $growthQuery)->whereMonth('created_at', $m);

                $monthlyStats[] = [
                    'name' => $monthName,
                    'male' => (clone $baseForMonth)->where('sex', 'Male')->count(),
                    'female' => (clone $baseForMonth)->where('sex', 'Female')->count(),
                    'deceased' => (clone $baseForMonth)->where('status', 'Deceased')->count(),
                ];
            }

            $heatmapQuery = clone $populationQuery;
            $allBarangayStats = $heatmapQuery->select('barangay as name', DB::raw('count(*) as count'))
                ->groupBy('barangay')
                ->orderByDesc('count')
                ->get();

            $maxDensity = $allBarangayStats->max('count') ?: 1;
            $allBarangayStats = $allBarangayStats->map(function ($stat) use ($maxDensity) {
                $stat->intensity = $stat->count / $maxDensity;
                return $stat;
            });

            return [
                'total' => (clone $populationQuery)->count(),
                'active' => (clone $populationQuery)->where('status', 'Active')->count(),
                'pending' => (clone $populationQuery)->where('status', 'Pending')->count(),
                'deceased' => (clone $populationQuery)->where('status', 'Deceased')->count(),
                'centenarians' => (clone $populationQuery)->where('age', '>=', 100)->where('status', '!=', 'Deceased')->count(),
                'monthlyStats' => $monthlyStats,
                'ageRanges' => [
                    ['range' => '60-65', 'count' => (clone $populationQuery)->whereBetween('age', [60, 65])->count()],
                    ['range' => '66-70', 'count' => (clone $populationQuery)->whereBetween('age', [66, 70])->count()],
                    ['range' => '71-75', 'count' => (clone $populationQuery)->whereBetween('age', [71, 75])->count()],
                    ['range' => '76-80', 'count' => (clone $populationQuery)->whereBetween('age', [76, 80])->count()],
                    ['range' => '81-85', 'count' => (clone $populationQuery)->whereBetween('age', [81, 85])->count()],
                    ['range' => '86-90', 'count' => (clone $populationQuery)->whereBetween('age', [86, 90])->count()],
                    ['range' => '91+', 'count' => (clone $populationQuery)->where('age', '>', 90)->count()],
                ],
                'genders' => [
                    ['name' => 'Male', 'value' => (clone $populationQuery)->where('sex', 'Male')->count()],
                    ['name' => 'Female', 'value' => (clone $populationQuery)->where('sex', 'Female')->count()],
                ],
                'topBarangays' => $allBarangayStats->take(5),
                'allBarangayStats' => $allBarangayStats,
            ];
        });

        return response()->json($stats);
    }

    /**
     * Get seniors whose birthday is today (Asia/Manila) + auto-correct their age.
     * Handles Feb 29 birthdays on Feb 28 in non-leap years and restricts to active seniors.
     */
    public function birthdays()
    {
        $today = Carbon::now('Asia/Manila')->startOfDay();
        $month = $today->month;
        $day = $today->day;
        $includeLeapDay = ($month === 2 && $day === 28 && !$today->isLeapYear());

        $seniors = Senior::whereMonth('date_of_birth', $month)
            ->where(function ($q) use ($day, $includeLeapDay) {
                $q->whereDay('date_of_birth', $day);
                if ($includeLeapDay) {
                    $q->orWhereDay('date_of_birth', 29);
                }
            })
            ->whereNotNull('date_of_birth')
            ->whereDate('date_of_birth', '>', Senior::PLACEHOLDER_DATE_OF_BIRTH)
            ->whereIn('status', ['Active', 'active', 'approved', 'Approved'])
            ->whereDoesntHave('vacancyRecord', function ($q) {
                $q->where('reason', OscaIdVacancy::REASON_DECEASED);
            })
            ->orderBy('last_name')
            ->get();

        // Lazily correct ages from real birthdates only.
        $updated = 0;
        foreach ($seniors as $senior) {
            if (!$senior->hasKnownDateOfBirth()) {
                continue;
            }

            $correctAge = max(0, (int) $today->year - (int) $senior->date_of_birth->year);
            if ((int) $senior->age !== $correctAge) {
                $senior->timestamps = false;
                $senior->update(['age' => $correctAge]);
                $senior->age = $correctAge;
                $updated++;
            }
        }

        if ($updated > 0) {
            if (Cache::has('stats:cache_version')) {
                Cache::increment('stats:cache_version');
            } else {
                Cache::forever('stats:cache_version', 2);
            }
            if (Cache::has('seniors:cache_version')) {
                Cache::increment('seniors:cache_version');
            } else {
                Cache::forever('seniors:cache_version', 2);
            }
        }

        $mapped = $seniors->map(function ($s) use ($today, $includeLeapDay) {
            $photoUrl = $s->profile_photo_path ? '/api/storage/profiles/' . basename($s->profile_photo_path) : null;
            $age = $s->date_of_birth ? max(0, (int) $today->year - (int) $s->date_of_birth->year) : $s->resolvedAge();
            $isLeapDayBirthday = $s->date_of_birth && (int) $s->date_of_birth->month === 2 && (int) $s->date_of_birth->day === 29;
            return [
                'id' => $s->id,
                'oscaId' => $s->osca_id,
                'firstName' => $s->first_name,
                'middleName' => $s->middle_name,
                'lastName' => $s->last_name,
                'extensionName' => $s->extension_name,
                'name' => $s->full_name,
                'fullName' => $s->full_name,
                'age' => $age,
                'turningAge' => $age,
                'isCentenarian' => ($age ?? 0) >= 100,
                'sex' => $s->sex,
                'gender' => $s->sex,
                'barangay' => $s->barangay,
                'idPhoto' => $photoUrl,
                'profilePhotoPath' => $photoUrl,
                'birthMonthDay' => $s->date_of_birth?->format('M j'),
                'isLeapDayBirthday' => $isLeapDayBirthday,
                'isLeapDayObservedOnFeb28' => $isLeapDayBirthday && $includeLeapDay,
            ];
        });

        return response()->json([
            'count' => $seniors->count(),
            'date' => $today->format('F j, Y'),
            'seniors' => $mapped,
        ]);
    }
}

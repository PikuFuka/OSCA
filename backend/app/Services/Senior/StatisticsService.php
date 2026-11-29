<?php

namespace App\Services\Senior;

use App\Models\Senior;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class StatisticsService
{
    /**
     * Replaces SeniorController::statistics 47-query loop with 3 aggregated queries.
     * Cached 5 min (file/redis) and invalidated via SeniorObserver.
     */
    public function get(string $barangay = null, string $year = null): array
    {
        $cacheVersion = Cache::get('stats:cache_version', 1);
        $cacheKey = sprintf('stats:v5:%s:%s:%s', $cacheVersion, $barangay && $barangay !== 'All Barangays' ? $barangay : 'all', $year && $year !== 'All Years' ? $year : 'all');

        return Cache::remember($cacheKey, now()->addMinutes(5), function () use ($barangay, $year) {
            $deceasedVacancyQuery = \App\Models\OscaIdVacancy::query()->where('reason', \App\Models\OscaIdVacancy::REASON_DECEASED);
            $isAllYears = !$year || $year === 'All Years';
            $populationQuery = Senior::query();
            $growthQuery = Senior::query();

            $isSqlite = DB::connection()->getDriverName() === 'sqlite';
            $monthExpr = static fn (string $col) => $isSqlite
                ? "CAST(strftime('%m', $col) AS INTEGER)"
                : "MONTH($col)";
            $applyYearRange = static function ($query, string $col) use ($year) {
                return $query
                    ->where($col, '>=', "$year-01-01 00:00:00")
                    ->where($col, '<=', "$year-12-31 23:59:59");
            };

            if (!$isAllYears) {
                $end = "$year-12-31 23:59:59";
                $populationQuery->where(fn($q) => $q->where('created_at','<=',$end)->orWhereNull('created_at'));
                $applyYearRange($growthQuery, 'created_at');
            }
            if ($barangay && $barangay !== 'All Barangays') {
                $populationQuery->where('barangay', $barangay);
                $growthQuery->where('barangay', $barangay);
                $deceasedVacancyQuery->whereHas('senior', fn ($q) => $q->withTrashed()->where('barangay', $barangay));
            }

            // Single query for all 12 months split by sex and pending status
            $createdMonthSql = $monthExpr('created_at');
            $monthlyRows = (clone $growthQuery)
                ->selectRaw("
                    $createdMonthSql as m,
                    SUM(CASE WHEN LOWER(TRIM(COALESCE(sex, ''))) IN ('male', 'm') THEN 1 ELSE 0 END) as male,
                    SUM(CASE WHEN LOWER(TRIM(COALESCE(sex, ''))) IN ('female', 'f') THEN 1 ELSE 0 END) as female,
                    SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending
                ")
                ->whereNotNull('created_at')
                ->groupByRaw($createdMonthSql)
                ->get()->keyBy('m');

            // Mortality by the month the ID became vacant (death/removal recorded).
            // Seniors marked deceased without a deceased-vacancy record fall back to updated_at.
            $vacatedMonthSql = $monthExpr('vacated_at');
            $monthlyDeceasedRows = (clone $deceasedVacancyQuery)
                ->whereNotNull('vacated_at')
                ->when(!$isAllYears, fn ($q) => $applyYearRange($q, 'vacated_at'))
                ->selectRaw("$vacatedMonthSql as m, COUNT(*) as deceased")
                ->groupByRaw($vacatedMonthSql)
                ->get()->keyBy('m');

            $updatedMonthSql = $monthExpr('updated_at');
            $monthlyMarkedDeceasedRows = (clone $populationQuery)
                ->where('status', 'Deceased')
                ->whereDoesntHave('vacancyRecord', fn ($q) => $q->where('reason', \App\Models\OscaIdVacancy::REASON_DECEASED))
                ->whereNotNull('updated_at')
                ->when(!$isAllYears, fn ($q) => $applyYearRange($q, 'updated_at'))
                ->selectRaw("$updatedMonthSql as m, COUNT(*) as deceased")
                ->groupByRaw($updatedMonthSql)
                ->get()->keyBy('m');

            // Single aggregated query for status and active gender counts (replaces 5 separate count queries).
            $statusBreakdown = (clone $populationQuery)->toBase()
                ->selectRaw("
                    COUNT(*) as total,
                    SUM(CASE WHEN status IN ('Active', 'active', 'approved', 'Approved') THEN 1 ELSE 0 END) as active,
                    SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending,
                    SUM(CASE WHEN status IN ('Active', 'active', 'approved', 'Approved') AND LOWER(TRIM(COALESCE(sex, ''))) IN ('male', 'm') THEN 1 ELSE 0 END) as male_active,
                    SUM(CASE WHEN status IN ('Active', 'active', 'approved', 'Approved') AND LOWER(TRIM(COALESCE(sex, ''))) IN ('female', 'f') THEN 1 ELSE 0 END) as female_active
                ")
                ->first();

            $total = (int) ($statusBreakdown->total ?? 0);
            $active = (int) ($statusBreakdown->active ?? 0);
            $pending = (int) ($statusBreakdown->pending ?? 0);
            $maleCount = (int) ($statusBreakdown->male_active ?? 0);
            $femaleCount = (int) ($statusBreakdown->female_active ?? 0);

            // Mortality includes members whose OSCA ID was released on death
            // (they may no longer carry status=Deceased) plus any still-marked.
            $deceasedFromVacancies = (clone $deceasedVacancyQuery)
                ->when(!$isAllYears, fn ($q) => $q->where('vacated_at', '<=', "$year-12-31 23:59:59"))
                ->count();
            $deceasedStillMarked = (clone $populationQuery)
                ->where('status', 'Deceased')
                ->whereDoesntHave('vacancyRecord', fn ($q) => $q->where('reason', \App\Models\OscaIdVacancy::REASON_DECEASED))
                ->count();
            $deceased = $deceasedFromVacancies + $deceasedStillMarked;

            // Registry demographics: living active members only, so dashboard
            // breakdowns (heatmap, ages, genders, centenarians) stay consistent
            // with the "Active Registry" count and exclude deceased/deleted/pending.
            $registryQuery = (clone $populationQuery)->whereIn('status', ['Active', 'active', 'approved', 'Approved']);

            $heatmap = (clone $registryQuery)
                ->whereNotNull('barangay')
                ->where('barangay', '!=', '')
                ->select('barangay as name', DB::raw('count(*) as count'))
                ->groupBy('barangay')->orderByDesc('count')->get();
            $max = $heatmap->max('count') ?: 1;
            $heatmap->each(fn($s) => $s->intensity = $s->count / $max);

            // Derive ages, brackets, centenarians, cumulative centenarian curve, and birthdays
            // in one unhydrated scan matching Senior::resolvedAge() and Senior::scopeCentenarians().
            $today = \Illuminate\Support\Carbon::today();
            $centenarianCutoff = $today->copy()->subYears(100)->toDateString();
            $todayMonthDay = $today->format('m-d');
            $yearStartBoundary = !$isAllYears ? "$year-01-01 00:00:00" : null;

            $ageCounts = [];
            $buckets = [
                '60-65' => 0,
                '66-70' => 0,
                '71-75' => 0,
                '76-80' => 0,
                '81-85' => 0,
                '86-90' => 0,
                '91+' => 0,
            ];
            $centenarians = 0;
            $centenariansBaseline = 0;
            $centenariansByMonth = array_fill(1, 12, 0);
            $birthdaysToday = 0;

            $seniorAgeRows = (clone $registryQuery)->toBase()->get(['date_of_birth', 'age', 'created_at']);
            foreach ($seniorAgeRows as $row) {
                $dobStr = $row->date_of_birth !== null ? substr((string) $row->date_of_birth, 0, 10) : null;
                $hasKnownDob = $dobStr !== null && $dobStr !== '' && $dobStr !== Senior::PLACEHOLDER_DATE_OF_BIRTH;

                if ($hasKnownDob && $dobStr > Senior::PLACEHOLDER_DATE_OF_BIRTH) {
                    if ($dobStr <= $centenarianCutoff) {
                        $centenarians++;
                        $createdStr = $row->created_at !== null ? (string) $row->created_at : null;
                        if (!$isAllYears && $createdStr !== null && $createdStr < $yearStartBoundary) {
                            $centenariansBaseline++;
                        } elseif ($createdStr !== null && preg_match('/^\d{4}-(\d{2})/', $createdStr, $mMatch)) {
                            $monthNum = (int) $mMatch[1];
                            if ($monthNum >= 1 && $monthNum <= 12) {
                                $centenariansByMonth[$monthNum]++;
                            }
                        } else {
                            $centenariansBaseline++;
                        }
                    }
                    if (substr($dobStr, 5, 5) === $todayMonthDay) {
                        $birthdaysToday++;
                    }
                }

                if ($hasKnownDob) {
                    $age = (int) \Illuminate\Support\Carbon::parse($dobStr)->age;
                } else {
                    $storedAge = $row->age !== null ? (int) $row->age : null;
                    $age = ($storedAge !== null && $storedAge >= 0 && $storedAge <= Senior::MAX_VERIFIED_HUMAN_AGE)
                        ? $storedAge
                        : null;
                }

                if ($age === null || $age < 0 || $age > Senior::MAX_VERIFIED_HUMAN_AGE) {
                    continue;
                }

                $ageCounts[$age] = ($ageCounts[$age] ?? 0) + 1;

                if ($age >= 60 && $age <= 65) $buckets['60-65']++;
                elseif ($age >= 66 && $age <= 70) $buckets['66-70']++;
                elseif ($age >= 71 && $age <= 75) $buckets['71-75']++;
                elseif ($age >= 76 && $age <= 80) $buckets['76-80']++;
                elseif ($age >= 81 && $age <= 85) $buckets['81-85']++;
                elseif ($age >= 86 && $age <= 90) $buckets['86-90']++;
                elseif ($age > 90) $buckets['91+']++;
            }

            $monthlyStats = [];
            $runningCentenarians = $centenariansBaseline;
            for ($m = 1; $m <= 12; $m++) {
                $row = $monthlyRows->get($m);
                $deceasedCount = (int) ($monthlyDeceasedRows->get($m)->deceased ?? 0)
                    + (int) ($monthlyMarkedDeceasedRows->get($m)->deceased ?? 0);
                $runningCentenarians += $centenariansByMonth[$m];
                $monthlyStats[] = [
                    'name' => date('M', mktime(0, 0, 0, $m, 1)),
                    'male' => (int) ($row->male ?? 0),
                    'female' => (int) ($row->female ?? 0),
                    'deceased' => $deceasedCount,
                    'pending' => (int) ($row->pending ?? 0),
                    'centenarians' => $runningCentenarians,
                ];
            }

            // Rank Peak Ages strictly by highest count, breaking ties youngest-first.
            $topAges = collect($ageCounts)
                ->map(fn ($count, $age) => ['age' => (int) $age, 'count' => (int) $count])
                ->sort(static fn ($a, $b) => ($b['count'] <=> $a['count']) ?: ($a['age'] <=> $b['age']))
                ->take(10)
                ->values();

            $ageRanges = [];
            foreach ($buckets as $range => $count) {
                $ageRanges[] = ['range' => $range, 'count' => $count];
            }

            return [
                'total' => $total,
                'active' => $active,
                'pending' => $pending,
                'deceased' => $deceased,
                'centenarians' => $centenarians,
                'birthdaysToday' => $birthdaysToday,
                'monthlyStats' => $monthlyStats,
                'ageRanges' => $ageRanges,
                'genders' => [
                    ['name'=>'Male','value'=>$maleCount],
                    ['name'=>'Female','value'=>$femaleCount],
                ],
                'topBarangays' => $heatmap->take(5),
                'allBarangayStats' => $heatmap,
                'topAges' => $topAges,
            ];
        });
    }

    public function clearCache(): void
    {
        if (Cache::has('stats:cache_version')) {
            Cache::increment('stats:cache_version');
        } else {
            Cache::forever('stats:cache_version', 2);
        }
    }
}

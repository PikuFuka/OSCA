<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OscaIdVacancy;
use Illuminate\Http\Request;

class OscaIdVacancyController extends Controller
{
    public function index(Request $request)
    {
        $sort = strtolower(trim((string) $request->get('sort', 'recent')));
        $query = OscaIdVacancy::query();

        if ($sort === 'reuse') {
            // Prioritize Deleted IDs (immediate reuse), then oldest vacated Deceased IDs (FIFO).
            $query
                ->orderByRaw("CASE WHEN reason = ? THEN 0 ELSE 1 END", [OscaIdVacancy::REASON_DELETED])
                ->orderBy('vacated_at')
                ->orderBy('osca_id');
        } else {
            $query
                ->orderByDesc('vacated_at')
                ->orderBy('osca_id');
        }

        $search = trim((string) $request->get('search', ''));

        if ($search !== '') {
            $query->where(function ($query) use ($search) {
                $query->where('osca_id', 'like', "%{$search}%")
                    ->orWhere('past_holder_name', 'like', "%{$search}%");
            });
        }

        $vacancies = $query->get();
        $mapped = $vacancies->map(fn (OscaIdVacancy $vacancy) => [
            'id' => $vacancy->id,
            'oscaId' => $vacancy->osca_id,
            'reason' => $vacancy->reason,
            'pastHolder' => $vacancy->past_holder_name,
            'vacatedAt' => $vacancy->vacated_at?->format('Y-m-d'),
        ])->values();

        return response()->json([
            'data' => $mapped,
            'recommended' => $sort === 'reuse' ? $mapped->first() : null,
            'total' => $mapped->count(),
        ]);
    }
}

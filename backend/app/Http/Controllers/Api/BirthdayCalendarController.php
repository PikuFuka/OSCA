<?php

namespace App\Http\Controllers\Api;

use App\Exports\BirthdayCelebrantsExport;
use App\Http\Controllers\Controller;
use App\Services\Senior\BirthdayCalendarService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Facades\Excel;

class BirthdayCalendarController extends Controller
{
    public function __construct(
        private readonly BirthdayCalendarService $birthdayService
    ) {
    }

    /**
     * GET /api/birthdays/month?year=2026&month=3&barangay=&age_bracket=&sex=
     */
    public function month(Request $request): JsonResponse
    {
        $today = $this->birthdayService->manilaToday();
        $validated = $request->validate([
            'year' => 'nullable|integer|min:1900|max:2100',
            'month' => 'nullable|integer|min:1|max:12',
            'barangay' => 'nullable|string|max:120',
            'age_bracket' => 'nullable|in:all,60-69,70-79,80+',
            'sex' => 'nullable|in:all,Male,Female,male,female',
        ]);

        $year = (int) ($validated['year'] ?? $today->year);
        $month = (int) ($validated['month'] ?? $today->month);

        $data = $this->birthdayService->getMonthData($year, $month, [
            'barangay' => $validated['barangay'] ?? null,
            'age_bracket' => ($validated['age_bracket'] ?? 'all') === 'all' ? null : $validated['age_bracket'],
            'sex' => ($validated['sex'] ?? 'all') === 'all' ? null : $validated['sex'],
        ]);

        return response()->json($data);
    }

    /**
     * GET /api/birthdays/day?year=2026&month=3&day=11&barangay=&age_bracket=&sex=&search=&sort=name_asc&page=1&per_page=12
     */
    public function day(Request $request): JsonResponse
    {
        $today = $this->birthdayService->manilaToday();
        $validated = $request->validate([
            'year' => 'nullable|integer|min:1900|max:2100',
            'month' => 'nullable|integer|min:1|max:12',
            'day' => 'nullable|integer|min:1|max:31',
            'barangay' => 'nullable|string|max:120',
            'age_bracket' => 'nullable|in:all,60-69,70-79,80+',
            'sex' => 'nullable|in:all,Male,Female,male,female',
            'search' => 'nullable|string|max:120',
            'sort' => 'nullable|in:name_asc,name_desc,barangay_asc,age_desc,age_asc',
            'page' => 'nullable|integer|min:1',
            'per_page' => 'nullable|integer|min:1|max:100',
            'all' => 'nullable|boolean',
        ]);

        $year = (int) ($validated['year'] ?? $today->year);
        $month = (int) ($validated['month'] ?? $today->month);
        $day = (int) ($validated['day'] ?? $today->day);

        $data = $this->birthdayService->getDayData($year, $month, $day, [
            'barangay' => $validated['barangay'] ?? null,
            'age_bracket' => ($validated['age_bracket'] ?? 'all') === 'all' ? null : $validated['age_bracket'],
            'sex' => ($validated['sex'] ?? 'all') === 'all' ? null : $validated['sex'],
            'search' => $validated['search'] ?? null,
            'sort' => $validated['sort'] ?? 'name_asc',
            'page' => $validated['page'] ?? 1,
            'per_page' => $validated['per_page'] ?? 12,
            'all' => $request->boolean('all'),
        ]);

        return response()->json($data);
    }

    /**
     * GET /api/birthdays/upcoming?days=7&barangay=&age_bracket=&sex=
     */
    public function upcoming(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'days' => 'nullable|integer|min:1|max:31',
            'barangay' => 'nullable|string|max:120',
            'age_bracket' => 'nullable|in:all,60-69,70-79,80+',
            'sex' => 'nullable|in:all,Male,Female,male,female',
        ]);

        $days = (int) ($validated['days'] ?? 7);
        $data = $this->birthdayService->getUpcomingData($days, [
            'barangay' => $validated['barangay'] ?? null,
            'age_bracket' => ($validated['age_bracket'] ?? 'all') === 'all' ? null : $validated['age_bracket'],
            'sex' => ($validated['sex'] ?? 'all') === 'all' ? null : $validated['sex'],
        ]);

        return response()->json($data);
    }

    /**
     * PATCH /api/birthdays/greetings/{seniorId}
     */
    public function updateGreeting(Request $request, int $seniorId): JsonResponse
    {
        $today = $this->birthdayService->manilaToday();
        $validated = $request->validate([
            'year' => 'nullable|integer|min:1900|max:2100',
            'greeted' => 'nullable|boolean',
            'gift_given' => 'nullable|boolean',
            'notes' => 'nullable|string|max:255',
        ]);

        $year = (int) ($validated['year'] ?? $today->year);
        $result = $this->birthdayService->updateGreeting(
            $seniorId,
            $year,
            $validated,
            $request->user()?->id
        );

        return response()->json([
            'message' => 'Birthday greeting status updated.',
            'greeting' => $result,
        ]);
    }

    /**
     * GET /api/birthdays/export?scope=day|month&year=2026&month=3&day=11&...
     */
    public function export(Request $request)
    {
        $today = $this->birthdayService->manilaToday();
        $validated = $request->validate([
            'scope' => 'nullable|in:day,month',
            'format' => 'nullable|in:xlsx,json',
            'year' => 'nullable|integer|min:1900|max:2100',
            'month' => 'nullable|integer|min:1|max:12',
            'day' => 'nullable|integer|min:1|max:31',
            'barangay' => 'nullable|string|max:120',
            'age_bracket' => 'nullable|in:all,60-69,70-79,80+',
            'sex' => 'nullable|in:all,Male,Female,male,female',
            'search' => 'nullable|string|max:120',
            'sort' => 'nullable|in:name_asc,name_desc,barangay_asc,age_desc,age_asc',
        ]);

        $scope = $validated['scope'] ?? 'day';
        $format = $validated['format'] ?? 'xlsx';
        $year = (int) ($validated['year'] ?? $today->year);
        $month = (int) ($validated['month'] ?? $today->month);
        $day = isset($validated['day']) ? (int) $validated['day'] : (int) $today->day;

        $barangay = $validated['barangay'] ?? null;
        $ageBracket = ($validated['age_bracket'] ?? 'all') === 'all' ? null : $validated['age_bracket'];
        $sex = ($validated['sex'] ?? 'all') === 'all' ? null : $validated['sex'];

        $payload = $this->birthdayService->getExportRecords($scope, $year, $month, $day, [
            'barangay' => $barangay,
            'age_bracket' => $ageBracket,
            'sex' => $sex,
            'search' => $validated['search'] ?? null,
            'sort' => $validated['sort'] ?? 'name_asc',
        ]);

        $titleSuffix = [];
        if ($barangay && $barangay !== 'All Barangays') {
            $titleSuffix[] = mb_strtoupper($barangay);
        }
        if ($ageBracket) {
            $titleSuffix[] = 'AGES ' . strtoupper($ageBracket);
        }
        if ($sex) {
            $titleSuffix[] = strtoupper($sex);
        }
        $fullReportTitle = $payload['title'] . (!empty($titleSuffix) ? ' - ' . implode(' - ', $titleSuffix) : '');

        $filterParts = [
            $barangay && $barangay !== 'All Barangays' ? "Brgy. {$barangay}" : 'All Barangays',
            $ageBracket ? "Ages {$ageBracket}" : 'All Ages',
            $sex ? ucfirst(strtolower($sex)) : 'All Sexes',
        ];
        if (!empty($validated['search'])) {
            $filterParts[] = 'Search: ' . $validated['search'];
        }

        $adminName = $request->user()?->name ?? 'Administrator';

        if ($format === 'json') {
            return response()->json([
                'scope' => $payload['scope'],
                'title' => $payload['printTitle'],
                'subtitle' => $payload['subtitle'],
                'filterSummary' => implode(' · ', $filterParts),
                'generatedBy' => $adminName,
                'generatedAt' => \Illuminate\Support\Carbon::now('Asia/Manila')->format('F j, Y h:i A'),
                'total' => count($payload['records']),
                'records' => $payload['records'],
            ]);
        }

        $leftLogoPath = base_path('../frontend/img/pjn_logo.png');
        $rightLogoPath = base_path('../frontend/img/osca_logo.png');

        $export = new BirthdayCelebrantsExport(
            $scope === 'day' ? 'Day Celebrants' : 'Senior Birthdays',
            $fullReportTitle,
            $payload['records'],
            $adminName,
            'Municipality of Pagsanjan, Province of Laguna',
            'Office of Senior Citizens Affairs (OSCA)',
            $leftLogoPath,
            $rightLogoPath
        );

        $brgySlug = ($barangay && $barangay !== 'All Barangays') ? '-' . Str::slug($barangay, '-') : '';
        $filename = "Senior-Birthdays-{$payload['filenameSlug']}{$brgySlug}.xlsx";

        return Excel::download($export, $filename, \Maatwebsite\Excel\Excel::XLSX, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }
}

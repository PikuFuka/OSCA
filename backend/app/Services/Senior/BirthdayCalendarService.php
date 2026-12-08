<?php

namespace App\Services\Senior;

use App\Models\BirthdayGreeting;
use App\Models\OscaIdVacancy;
use App\Models\Senior;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class BirthdayCalendarService
{
    public const TIMEZONE = 'Asia/Manila';

    private ?bool $hasGeneratedBirthColumns = null;

    private ?bool $hasGreetingsTable = null;

    private function greetingsTableExists(): bool
    {
        if ($this->hasGreetingsTable === null) {
            $this->hasGreetingsTable = Schema::hasTable('birthday_greetings');
        }

        return $this->hasGreetingsTable;
    }

    /**
     * Current date in Philippine Time (Asia/Manila).
     */
    public function manilaToday(): Carbon
    {
        return Carbon::now(self::TIMEZONE)->startOfDay();
    }

    /**
     * Check whether MySQL generated birth_month / birth_day columns exist.
     */
    private function hasGeneratedColumns(): bool
    {
        if ($this->hasGeneratedBirthColumns === null) {
            $driver = DB::connection()->getDriverName();
            $this->hasGeneratedBirthColumns = in_array($driver, ['mysql', 'mariadb'], true)
                && Schema::hasColumn('seniors', 'birth_month')
                && Schema::hasColumn('seniors', 'birth_day');
        }

        return $this->hasGeneratedBirthColumns;
    }

    private function monthExpression(): string
    {
        if ($this->hasGeneratedColumns()) {
            return 'birth_month';
        }

        return DB::connection()->getDriverName() === 'sqlite'
            ? "CAST(strftime('%m', date_of_birth) AS INTEGER)"
            : 'MONTH(date_of_birth)';
    }

    private function dayExpression(): string
    {
        if ($this->hasGeneratedColumns()) {
            return 'birth_day';
        }

        return DB::connection()->getDriverName() === 'sqlite'
            ? "CAST(strftime('%d', date_of_birth) AS INTEGER)"
            : 'DAY(date_of_birth)';
    }

    /**
     * Base query for living, active seniors with a real date of birth.
     * Excludes soft-deleted, deceased (status or deceased vacancy), pending,
     * inactive, transferred, and 1900-01-01 placeholder records.
     */
    public function activeSeniorsBaseQuery(): Builder
    {
        return Senior::query()
            ->whereIn('status', ['Active', 'active', 'approved', 'Approved'])
            ->whereNotNull('date_of_birth')
            ->whereDate('date_of_birth', '>', Senior::PLACEHOLDER_DATE_OF_BIRTH)
            ->whereDoesntHave('vacancyRecord', function ($q) {
                $q->where('reason', OscaIdVacancy::REASON_DECEASED);
            });
    }

    /**
     * Apply barangay, sex, age_bracket (evaluated for target year), and search filters.
     */
    private function applyFilters(Builder $query, int $targetYear, array $filters): Builder
    {
        $barangay = isset($filters['barangay']) ? trim((string) $filters['barangay']) : '';
        if ($barangay !== '' && $barangay !== 'All Barangays') {
            $query->where('barangay', $barangay);
        }

        $sex = isset($filters['sex']) ? strtolower(trim((string) $filters['sex'])) : '';
        if (in_array($sex, ['male', 'm'], true)) {
            $query->whereRaw("LOWER(TRIM(COALESCE(sex, ''))) IN ('male', 'm')");
        } elseif (in_array($sex, ['female', 'f'], true)) {
            $query->whereRaw("LOWER(TRIM(COALESCE(sex, ''))) IN ('female', 'f')");
        }

        $ageBracket = isset($filters['age_bracket']) ? trim((string) $filters['age_bracket']) : '';
        $minBirthYear = $targetYear - Senior::MAX_VERIFIED_HUMAN_AGE;
        if ($ageBracket === '60-69') {
            $from = ($targetYear - 69) . '-01-01';
            $to = ($targetYear - 60) . '-12-31';
            $query->whereDate('date_of_birth', '>=', $from)
                ->whereDate('date_of_birth', '<=', $to);
        } elseif ($ageBracket === '70-79') {
            $from = ($targetYear - 79) . '-01-01';
            $to = ($targetYear - 70) . '-12-31';
            $query->whereDate('date_of_birth', '>=', $from)
                ->whereDate('date_of_birth', '<=', $to);
        } elseif ($ageBracket === '80+') {
            $from = $minBirthYear . '-01-01';
            $to = ($targetYear - 80) . '-12-31';
            $query->whereDate('date_of_birth', '>=', $from)
                ->whereDate('date_of_birth', '<=', $to);
        }

        $search = isset($filters['search']) ? trim((string) $filters['search']) : '';
        if ($search !== '') {
            $like = '%' . strtolower($search) . '%';
            $query->where(function (Builder $q) use ($like) {
                $q->whereRaw("LOWER(COALESCE(first_name, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(middle_name, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(last_name, '')) LIKE ?", [$like])
                    ->orWhereRaw("LOWER(COALESCE(osca_id, '')) LIKE ?", [$like]);

                if (DB::connection()->getDriverName() !== 'sqlite') {
                    $q->orWhereRaw("LOWER(CONCAT_WS(' ', first_name, middle_name, last_name)) LIKE ?", [$like])
                        ->orWhereRaw("LOWER(CONCAT_WS(' ', first_name, last_name)) LIKE ?", [$like]);
                } else {
                    $q->orWhereRaw("LOWER(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, ''))) LIKE ?", [$like])
                        ->orWhereRaw("LOWER(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(middle_name, '') || ' ' || COALESCE(last_name, ''))) LIKE ?", [$like]);
                }
            });
        }

        return $query;
    }

    /**
     * Fetch grouped birthday counts per day for a given month + summary stats.
     * Uses a single grouped SQL query for day counts.
     */
    public function getMonthData(int $year, int $month, array $filters = []): array
    {
        $today = $this->manilaToday();
        $isLeapYear = Carbon::create($year, 1, 1, 0, 0, 0, self::TIMEZONE)->isLeapYear();
        $monthExpr = $this->monthExpression();
        $dayExpr = $this->dayExpression();

        $base = $this->applyFilters($this->activeSeniorsBaseQuery(), $year, $filters);

        if ($this->hasGeneratedColumns()) {
            $base->where('birth_month', $month);
        } else {
            $base->whereRaw("{$monthExpr} = ?", [$month]);
        }

        // Fold Feb 29 into Feb 28 in non-leap years in a single grouped query
        $observedDaySql = ($month === 2 && !$isLeapYear)
            ? "CASE WHEN {$dayExpr} = 29 THEN 28 ELSE {$dayExpr} END"
            : $dayExpr;

        $groupedRows = (clone $base)
            ->toBase()
            ->selectRaw("{$observedDaySql} AS observed_day, COUNT(*) AS birthday_count, SUM(CASE WHEN {$dayExpr} = 29 THEN 1 ELSE 0 END) AS leap_day_count")
            ->groupByRaw($observedDaySql)
            ->orderByRaw("{$observedDaySql} ASC")
            ->get();

        $days = [];
        $leapDayObservedCount = 0;
        $totalBirthdays = 0;
        $busiestDay = null;

        foreach ($groupedRows as $row) {
            $dayNum = (int) $row->observed_day;
            $count = (int) $row->birthday_count;
            if ($dayNum < 1 || $dayNum > 31 || $count <= 0) {
                continue;
            }

            $days[(string) $dayNum] = $count;
            $totalBirthdays += $count;

            if ($month === 2 && !$isLeapYear && $dayNum === 28) {
                $leapDayObservedCount = (int) ($row->leap_day_count ?? 0);
            }

            if ($busiestDay === null || $count > $busiestDay['count']) {
                $dateObj = Carbon::create($year, $month, $dayNum, 0, 0, 0, self::TIMEZONE);
                $busiestDay = [
                    'day' => $dayNum,
                    'date' => $dateObj->format('Y-m-d'),
                    'label' => $dateObj->format('F j'),
                    'count' => $count,
                ];
            }
        }

        // Oldest celebrant in this month (plausible birthdates only)
        $oldestBirthFloor = ($year - Senior::MAX_VERIFIED_HUMAN_AGE) . '-01-01';
        $oldestModel = (clone $base)
            ->whereDate('date_of_birth', '>=', $oldestBirthFloor)
            ->orderBy('date_of_birth', 'asc')
            ->first(['id', 'osca_id', 'first_name', 'middle_name', 'last_name', 'extension_name', 'barangay', 'date_of_birth']);

        $oldestCelebrant = null;
        if ($oldestModel && $oldestModel->date_of_birth) {
            $dobDay = (int) $oldestModel->date_of_birth->day;
            $observedDay = ($month === 2 && !$isLeapYear && $dobDay === 29) ? 28 : $dobDay;
            $obsDate = Carbon::create($year, $month, $observedDay, 0, 0, 0, self::TIMEZONE);
            $turningAge = max(0, $year - (int) $oldestModel->date_of_birth->year);

            $oldestCelebrant = [
                'id' => $oldestModel->id,
                'oscaId' => $oldestModel->osca_id,
                'fullName' => $oldestModel->full_name,
                'barangay' => $oldestModel->barangay,
                'turningAge' => $turningAge,
                'day' => $observedDay,
                'date' => $obsDate->format('Y-m-d'),
                'dateLabel' => $obsDate->format('F j'),
                'isLeapDayObservedOnFeb28' => ($month === 2 && !$isLeapYear && $dobDay === 29),
            ];
        }

        // Count how many distinct days in this month have birthdays
        $daysWithBirthdays = count($days);

        return [
            'year' => $year,
            'month' => $month,
            'isLeapYear' => $isLeapYear,
            'daysInMonth' => Carbon::create($year, $month, 1, 0, 0, 0, self::TIMEZONE)->daysInMonth,
            'today' => $today->format('Y-m-d'),
            'timezone' => self::TIMEZONE,
            'days' => (object) $days,
            'leapDayObservedOnFeb28Count' => $leapDayObservedCount,
            'summary' => [
                'totalBirthdays' => $totalBirthdays,
                'daysWithBirthdays' => $daysWithBirthdays,
                'busiestDay' => $busiestDay,
                'oldestCelebrant' => $oldestCelebrant,
            ],
        ];
    }

    /**
     * Fetch full celebrant details for a specific selected date (with filters, search, sort, pagination).
     */
    public function getDayData(int $year, int $month, int $day, array $filters = []): array
    {
        $today = $this->manilaToday();
        $isLeapYear = Carbon::create($year, 1, 1, 0, 0, 0, self::TIMEZONE)->isLeapYear();
        $maxDay = Carbon::create($year, $month, 1, 0, 0, 0, self::TIMEZONE)->daysInMonth;
        $safeDay = max(1, min($maxDay, $day));

        $selectedDate = Carbon::create($year, $month, $safeDay, 0, 0, 0, self::TIMEZONE);
        $isToday = $selectedDate->isSameDay($today);

        $includeLeapDay = ($month === 2 && $safeDay === 28 && !$isLeapYear);
        $targetDays = $includeLeapDay ? [28, 29] : [$safeDay];

        // Unfiltered-by-search total (still respects global barangay/age/sex filters)
        $filtersWithoutSearch = $filters;
        unset($filtersWithoutSearch['search']);

        $baseNoSearch = $this->buildDayQuery($year, $month, $targetDays, $filtersWithoutSearch);
        $totalCount = (clone $baseNoSearch)->count();

        $query = $this->buildDayQuery($year, $month, $targetDays, $filters);
        $filteredCount = (clone $query)->count();

        // Greeting summary for the matched day set
        $greetedStats = null;
        if ($this->greetingsTableExists()) {
            $greetedStats = BirthdayGreeting::query()
                ->where('year', $year)
                ->whereIn('senior_id', (clone $query)->select('id'))
                ->selectRaw('SUM(CASE WHEN greeted = 1 THEN 1 ELSE 0 END) as greeted_count, SUM(CASE WHEN gift_given = 1 THEN 1 ELSE 0 END) as gift_count')
                ->first();
        }

        $sort = (string) ($filters['sort'] ?? 'name_asc');
        $this->applySort($query, $sort);

        $all = !empty($filters['all']);
        $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 12)));
        $page = max(1, (int) ($filters['page'] ?? 1));

        $columns = [
            'id',
            'osca_id',
            'first_name',
            'middle_name',
            'last_name',
            'extension_name',
            'date_of_birth',
            'age',
            'sex',
            'barangay',
            'contact_number',
            'profile_photo_path',
        ];

        if ($all) {
            $rows = $query->get($columns);
            $lastPage = 1;
            $from = $rows->count() > 0 ? 1 : 0;
            $to = $rows->count();
            $currentPage = 1;
        } else {
            $paginator = $query->paginate($perPage, $columns, 'page', $page);
            $rows = $paginator->getCollection();
            $lastPage = $paginator->lastPage();
            $from = $paginator->firstItem() ?? 0;
            $to = $paginator->lastItem() ?? 0;
            $currentPage = $paginator->currentPage();
        }

        $greetingsMap = $this->loadGreetingsMap($rows->pluck('id')->all(), $year);

        $seniors = $rows->map(function (Senior $senior) use ($year, $isToday, $includeLeapDay, $greetingsMap) {
            return $this->formatCelebrant($senior, $year, $isToday, $includeLeapDay, $greetingsMap->get($senior->id));
        })->values();

        return [
            'date' => $selectedDate->format('Y-m-d'),
            'year' => $year,
            'month' => $month,
            'day' => $safeDay,
            'isToday' => $isToday,
            'isLeapYear' => $isLeapYear,
            'label' => $selectedDate->format('F j'),
            'fullDateLabel' => $selectedDate->format('F j, Y'),
            'totalCount' => $totalCount,
            'filteredCount' => $filteredCount,
            'greetedCount' => (int) ($greetedStats->greeted_count ?? 0),
            'giftGivenCount' => (int) ($greetedStats->gift_count ?? 0),
            'pagination' => [
                'currentPage' => $currentPage,
                'lastPage' => $lastPage,
                'perPage' => $all ? max(1, $filteredCount) : $perPage,
                'total' => $filteredCount,
                'from' => $from,
                'to' => $to,
            ],
            'seniors' => $seniors,
        ];
    }

    /**
     * Fetch all celebrants for a day or an entire month (used for Excel export & A4 print sheets).
     * Mirrors the exact columns of MasterlistSheet & ReportView while masking sensitive PII per RA 10173.
     */
    public function getExportRecords(string $scope, int $year, int $month, ?int $day, array $filters = []): array
    {
        $isLeapYear = Carbon::create($year, 1, 1, 0, 0, 0, self::TIMEZONE)->isLeapYear();
        $columns = [
            'id',
            'osca_id',
            'former_osca_id',
            'first_name',
            'middle_name',
            'last_name',
            'extension_name',
            'date_of_birth',
            'age',
            'sex',
            'barangay',
            'street_address',
            'contact_number',
            'rrn',
            'national_id',
            'pension_status',
            'status',
            'created_at',
        ];

        if ($scope === 'day') {
            $maxDay = Carbon::create($year, $month, 1, 0, 0, 0, self::TIMEZONE)->daysInMonth;
            $safeDay = max(1, min($maxDay, (int) ($day ?? 1)));
            $selectedDate = Carbon::create($year, $month, $safeDay, 0, 0, 0, self::TIMEZONE);
            $includeLeapDay = ($month === 2 && $safeDay === 28 && !$isLeapYear);
            $query = $this->buildDayQuery($year, $month, $includeLeapDay ? [28, 29] : [$safeDay], $filters);
            $this->applySort($query, (string) ($filters['sort'] ?? 'name_asc'));

            $rows = $query->get($columns);

            return [
                'scope' => 'day',
                'title' => 'SENIOR CITIZENS BIRTHDAY CELEBRANTS - ' . strtoupper($selectedDate->format('F j, Y')),
                'printTitle' => 'Senior Birthday Celebrants – ' . $selectedDate->format('F j, Y'),
                'subtitle' => $selectedDate->format('F j, Y'),
                'filenameSlug' => $selectedDate->format('F-j-Y'),
                'records' => $rows->map(
                    fn (Senior $s) => $this->formatExportRow($s, $year, $includeLeapDay)
                )->values()->all(),
            ];
        }

        // Month scope
        $monthExpr = $this->monthExpression();
        $dayExpr = $this->dayExpression();
        $query = $this->applyFilters($this->activeSeniorsBaseQuery(), $year, $filters);

        if ($this->hasGeneratedColumns()) {
            $query->where('birth_month', $month);
        } else {
            $query->whereRaw("{$monthExpr} = ?", [$month]);
        }

        $observedDaySql = ($month === 2 && !$isLeapYear)
            ? "CASE WHEN {$dayExpr} = 29 THEN 28 ELSE {$dayExpr} END"
            : $dayExpr;

        $query->orderByRaw("{$observedDaySql} ASC")
            ->orderBy('last_name', 'asc')
            ->orderBy('first_name', 'asc');

        $rows = $query->get($columns);
        $monthDate = Carbon::create($year, $month, 1, 0, 0, 0, self::TIMEZONE);

        $records = $rows->map(function (Senior $s) use ($year, $month, $isLeapYear) {
            $dobDay = (int) $s->date_of_birth->day;
            $isLeapObserved = ($month === 2 && !$isLeapYear && $dobDay === 29);

            return $this->formatExportRow($s, $year, $isLeapObserved);
        })->values()->all();

        return [
            'scope' => 'month',
            'title' => 'SENIOR CITIZENS BIRTHDAY CELEBRANTS - ' . strtoupper($monthDate->format('F Y')),
            'printTitle' => 'Senior Birthday Celebrants – ' . $monthDate->format('F Y'),
            'subtitle' => $monthDate->format('F Y'),
            'filenameSlug' => $monthDate->format('F-Y'),
            'records' => $records,
        ];
    }

    /**
     * Fetch upcoming birthdays within the next 7 or 30 days (Asia/Manila).
     */
    public function getUpcomingData(int $days = 7, array $filters = []): array
    {
        $clampedDays = max(1, min(31, $days));
        $today = $this->manilaToday();

        // Build lookup map from (birthMonth-birthDay) -> occurrence info
        $pairToOccurrence = [];
        $pairs = [];

        for ($offset = 0; $offset <= $clampedDays; $offset++) {
            $target = $today->copy()->addDays($offset);
            $m = (int) $target->month;
            $d = (int) $target->day;
            $isLeap = $target->isLeapYear();

            $occ = [
                'date' => $target->format('Y-m-d'),
                'year' => (int) $target->year,
                'month' => $m,
                'day' => $d,
                'label' => $target->format('F j'),
                'shortLabel' => $target->format('M j'),
                'daysUntil' => $offset,
                'isToday' => $offset === 0,
            ];

            $key = "{$m}-{$d}";
            if (!isset($pairToOccurrence[$key])) {
                $pairToOccurrence[$key] = $occ;
                $pairs[] = [$m, $d];
            }

            if ($m === 2 && $d === 28 && !$isLeap) {
                $leapKey = '2-29';
                if (!isset($pairToOccurrence[$leapKey])) {
                    $pairToOccurrence[$leapKey] = array_merge($occ, ['observedLeapDay' => true]);
                    $pairs[] = [2, 29];
                }
            }
        }

        $query = $this->applyFilters($this->activeSeniorsBaseQuery(), (int) $today->year, $filters);

        $monthExpr = $this->monthExpression();
        $dayExpr = $this->dayExpression();

        $query->where(function (Builder $q) use ($pairs, $monthExpr, $dayExpr) {
            foreach ($pairs as [$m, $d]) {
                $q->orWhere(function (Builder $sub) use ($m, $d, $monthExpr, $dayExpr) {
                    if ($this->hasGeneratedColumns()) {
                        $sub->where('birth_month', $m)->where('birth_day', $d);
                    } else {
                        $sub->whereRaw("{$monthExpr} = ? AND {$dayExpr} = ?", [$m, $d]);
                    }
                });
            }
        });

        $rows = $query->orderBy('last_name')->orderBy('first_name')->get([
            'id',
            'osca_id',
            'first_name',
            'middle_name',
            'last_name',
            'extension_name',
            'date_of_birth',
            'age',
            'sex',
            'barangay',
            'contact_number',
            'profile_photo_path',
        ]);

        // Group into occurrence dates sorted by daysUntil
        $groupsByDate = [];
        $yearsInvolved = array_unique(array_column($pairToOccurrence, 'year'));
        $greetingsByYear = [];
        foreach ($yearsInvolved as $yr) {
            $greetingsByYear[$yr] = $this->loadGreetingsMap($rows->pluck('id')->all(), $yr);
        }

        foreach ($rows as $senior) {
            if (!$senior->date_of_birth) {
                continue;
            }
            $m = (int) $senior->date_of_birth->month;
            $d = (int) $senior->date_of_birth->day;
            $key = "{$m}-{$d}";
            if (!isset($pairToOccurrence[$key])) {
                continue;
            }

            $occ = $pairToOccurrence[$key];
            $dateKey = $occ['date'];
            if (!isset($groupsByDate[$dateKey])) {
                $groupsByDate[$dateKey] = [
                    'date' => $occ['date'],
                    'year' => $occ['year'],
                    'month' => $occ['month'],
                    'day' => $occ['day'],
                    'label' => $occ['label'],
                    'shortLabel' => $occ['shortLabel'],
                    'daysUntil' => $occ['daysUntil'],
                    'isToday' => $occ['isToday'],
                    'count' => 0,
                    'seniors' => [],
                ];
            }

            $isLeapObserved = !empty($occ['observedLeapDay']) && $m === 2 && $d === 29;
            $greeting = $greetingsByYear[$occ['year']]->get($senior->id);
            $groupsByDate[$dateKey]['count']++;
            $groupsByDate[$dateKey]['seniors'][] = $this->formatCelebrant(
                $senior,
                $occ['year'],
                $occ['isToday'],
                $isLeapObserved,
                $greeting
            );
        }

        usort($groupsByDate, fn ($a, $b) => $a['daysUntil'] <=> $b['daysUntil']);

        $totalUpcoming = array_sum(array_column($groupsByDate, 'count'));

        return [
            'days' => $clampedDays,
            'today' => $today->format('Y-m-d'),
            'totalCount' => $totalUpcoming,
            'groups' => array_values($groupsByDate),
        ];
    }

    /**
     * Upsert greeting / gift tracking state for a senior in a given year.
     */
    public function updateGreeting(int $seniorId, int $year, array $payload, ?int $actorUserId = null): array
    {
        $senior = Senior::query()->findOrFail($seniorId);

        $existing = BirthdayGreeting::query()
            ->where('senior_id', $senior->id)
            ->where('year', $year)
            ->first();

        $greeted = array_key_exists('greeted', $payload)
            ? (bool) $payload['greeted']
            : ($existing ? (bool) $existing->greeted : false);
        $giftGiven = array_key_exists('gift_given', $payload)
            ? (bool) $payload['gift_given']
            : ($existing ? (bool) $existing->gift_given : false);
        $notes = array_key_exists('notes', $payload)
            ? ($payload['notes'] !== null ? trim((string) $payload['notes']) : null)
            : ($existing?->notes);

        $record = BirthdayGreeting::updateOrCreate(
            ['senior_id' => $senior->id, 'year' => $year],
            [
                'greeted' => $greeted,
                'gift_given' => $giftGiven,
                'notes' => $notes === '' ? null : $notes,
                'greeted_by' => ($greeted || $giftGiven) ? $actorUserId : null,
                'greeted_at' => ($greeted || $giftGiven) ? Carbon::now(self::TIMEZONE) : null,
            ]
        );

        return [
            'seniorId' => $record->senior_id,
            'year' => $record->year,
            'greeted' => (bool) $record->greeted,
            'giftGiven' => (bool) $record->gift_given,
            'notes' => $record->notes,
            'greetedAt' => $record->greeted_at?->setTimezone(self::TIMEZONE)->toIso8601String(),
        ];
    }

    private function buildDayQuery(int $year, int $month, array $targetDays, array $filters): Builder
    {
        $query = $this->applyFilters($this->activeSeniorsBaseQuery(), $year, $filters);

        if ($this->hasGeneratedColumns()) {
            $query->where('birth_month', $month)->whereIn('birth_day', $targetDays);
        } else {
            $monthExpr = $this->monthExpression();
            $dayExpr = $this->dayExpression();
            $placeholders = implode(',', array_fill(0, count($targetDays), '?'));
            $query->whereRaw("{$monthExpr} = ? AND {$dayExpr} IN ({$placeholders})", array_merge([$month], $targetDays));
        }

        return $query;
    }

    private function applySort(Builder $query, string $sort): void
    {
        switch ($sort) {
            case 'name_desc':
                $query->orderBy('last_name', 'desc')->orderBy('first_name', 'desc');
                break;
            case 'barangay_asc':
                $query->orderBy('barangay', 'asc')->orderBy('last_name', 'asc')->orderBy('first_name', 'asc');
                break;
            case 'age_desc':
                // Earlier birth date = older
                $query->orderBy('date_of_birth', 'asc')->orderBy('last_name', 'asc');
                break;
            case 'age_asc':
                $query->orderBy('date_of_birth', 'desc')->orderBy('last_name', 'asc');
                break;
            case 'name_asc':
            default:
                $query->orderBy('last_name', 'asc')->orderBy('first_name', 'asc')->orderBy('middle_name', 'asc');
                break;
        }
    }

    private function loadGreetingsMap(array $seniorIds, int $year): Collection
    {
        if (empty($seniorIds) || !$this->greetingsTableExists()) {
            return collect();
        }

        return BirthdayGreeting::query()
            ->where('year', $year)
            ->whereIn('senior_id', $seniorIds)
            ->get()
            ->keyBy('senior_id');
    }

    /**
     * Format a senior record for the birthday calendar while masking sensitive PII
     * (no raw contact_number, street_address, RRN, or national ID) per RA 10173.
     */
    private function formatCelebrant(
        Senior $senior,
        int $targetYear,
        bool $isToday,
        bool $isLeapDayObservedContext,
        ?BirthdayGreeting $greeting
    ): array {
        $dob = $senior->date_of_birth;
        $turningAge = $dob ? max(0, $targetYear - (int) $dob->year) : ($senior->resolvedAge() ?? 0);
        $isLeapDayBirthday = $dob && (int) $dob->month === 2 && (int) $dob->day === 29;
        $isLeapDayObservedOnFeb28 = $isLeapDayBirthday && $isLeapDayObservedContext;
        $photoUrl = $senior->profile_photo_path
            ? '/api/storage/profiles/' . basename($senior->profile_photo_path)
            : null;

        return [
            'id' => $senior->id,
            'oscaId' => $senior->osca_id,
            'firstName' => $senior->first_name,
            'middleName' => $senior->middle_name,
            'lastName' => $senior->last_name,
            'extensionName' => $senior->extension_name,
            'name' => $senior->full_name,
            'fullName' => $senior->full_name,
            'age' => $turningAge,
            'turningAge' => $turningAge,
            'isToday' => $isToday,
            'sex' => $senior->sex,
            'gender' => $senior->sex,
            'barangay' => $senior->barangay,
            'idPhoto' => $photoUrl,
            'profilePhotoPath' => $photoUrl,
            'birthMonthDay' => $dob ? $dob->format('M j') : null,
            'birthYear' => $dob ? (int) $dob->year : null,
            'isLeapDayBirthday' => $isLeapDayBirthday,
            'isLeapDayObservedOnFeb28' => $isLeapDayObservedOnFeb28,
            'hasContact' => !empty(trim((string) $senior->contact_number)),
            'maskedContact' => self::maskContactNumber($senior->contact_number),
            'greeting' => [
                'greeted' => (bool) ($greeting?->greeted ?? false),
                'giftGiven' => (bool) ($greeting?->gift_given ?? false),
                'notes' => $greeting?->notes,
                'greetedAt' => $greeting?->greeted_at?->setTimezone(self::TIMEZONE)->toIso8601String(),
            ],
        ];
    }

    /**
     * Format a row matching the exact MasterlistSheet / ReportView columns
     * with sensitive fields masked per the Data Privacy Act (RA 10173).
     */
    private function formatExportRow(Senior $senior, int $targetYear, bool $isLeapDayObservedContext): array
    {
        $dob = $senior->date_of_birth;
        $hasKnownDob = $senior->hasKnownDateOfBirth();
        $turningAge = $dob ? max(0, $targetYear - (int) $dob->year) : ($senior->resolvedAge() ?? 0);
        $isLeapDayBirthday = $dob && (int) $dob->month === 2 && (int) $dob->day === 29;
        $middleInitial = $senior->middle_name ? substr(trim((string) $senior->middle_name), 0, 1) . '.' : '';
        $masterlistFullName = trim(strtoupper(
            trim((string) $senior->last_name) . ', ' . trim((string) $senior->first_name) . ($middleInitial ? ' ' . $middleInitial : '')
        ));

        return [
            'id' => $senior->id,
            'fullName' => $senior->full_name,
            'masterlistFullName' => $masterlistFullName,
            'lastName' => $senior->last_name,
            'firstName' => $senior->first_name,
            'middleName' => $senior->middle_name,
            'extensionName' => $senior->extension_name,
            'maskedAddress' => $senior->barangay ? 'Brgy. ' . $senior->barangay : '—',
            'barangay' => $senior->barangay,
            'sex' => $senior->sex,
            'dateOfBirth' => ($dob && $hasKnownDob) ? $dob->format('m/d/Y') : '',
            'dateOfBirthFormatted' => ($dob && $hasKnownDob) ? $dob->format('M d, Y') : '—',
            'birthMonth' => ($dob && $hasKnownDob) ? $dob->format('m') : '',
            'birthDay' => ($dob && $hasKnownDob) ? $dob->format('d') : '',
            'birthYear' => ($dob && $hasKnownDob) ? $dob->format('Y') : '',
            'turningAge' => $turningAge,
            'maskedContact' => self::maskContactNumber($senior->contact_number) ?? '',
            'oscaId' => $senior->displayOscaId() ?? '',
            'maskedRrn' => self::maskIdentifier($senior->rrn) ?? '',
            'maskedNationalId' => self::maskIdentifier($senior->national_id) ?? '',
            'pensionStatus' => $senior->pension_status ?: 'None',
            'status' => ucfirst((string) $senior->status),
            'dateRegistered' => $senior->created_at ? $senior->created_at->setTimezone(self::TIMEZONE)->format('m/d/Y') : '',
            'isLeapDayObservedOnFeb28' => $isLeapDayBirthday && $isLeapDayObservedContext,
        ];
    }

    public static function maskIdentifier(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $clean = trim($value);
        if ($clean === '') {
            return null;
        }
        $len = strlen($clean);
        if ($len <= 4) {
            return str_repeat('*', $len);
        }

        return str_repeat('*', max(4, $len - 4)) . substr($clean, -4);
    }

    public static function maskContactNumber(?string $contact): ?string
    {
        if ($contact === null) {
            return null;
        }
        $digits = preg_replace('/[^0-9]/', '', $contact) ?? '';
        $len = strlen($digits);
        if ($len === 0) {
            return null;
        }
        if ($len <= 4) {
            return str_repeat('*', $len);
        }

        return substr($digits, 0, 4) . '-' . str_repeat('*', max(2, $len - 6)) . '-' . substr($digits, -2);
    }
}

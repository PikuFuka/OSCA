<?php

namespace Tests\Feature;

use App\Models\OscaIdVacancy;
use App\Models\Senior;
use App\Models\User;
use Database\Seeders\BirthdayCalendarSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class BirthdayCalendarTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => "{$role} User",
            'email' => strtolower($role) . '-' . uniqid() . '@osca.gov.ph',
            'password' => 'password123',
            'role' => $role,
        ]);
    }

    private function makeSenior(array $overrides = []): Senior
    {
        return Senior::create(array_merge([
            'osca_id' => 'OSCA-' . uniqid(),
            'first_name' => 'Juan',
            'middle_name' => 'Reyes',
            'last_name' => 'Dela Cruz',
            'date_of_birth' => '1950-03-11',
            'age' => 76,
            'sex' => 'Male',
            'pension_status' => 'Indigent',
            'barangay' => 'Anibong',
            'street_address' => '123 Private Street',
            'contact_number' => '09171234589',
            'rrn' => '12345678901234',
            'national_id' => '1111-2222-3333-4444',
            'status' => 'Active',
            'password' => 'password123',
        ], $overrides));
    }

    private function headersFor($model): array
    {
        return ['Authorization' => 'Bearer ' . $model->createToken('test')->plainTextToken];
    }

    public function test_birthday_calendar_endpoints_are_strictly_admin_only(): void
    {
        $admin = $this->makeUser('Admin');
        $staff = $this->makeUser('Staff');
        $senior = $this->makeSenior();

        // Guest -> 401
        $this->getJson('/api/birthdays/month?year=2026&month=3')->assertStatus(401);

        // Senior -> 403
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/birthdays/month?year=2026&month=3', $this->headersFor($senior))->assertStatus(403);

        // Staff -> 403
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/birthdays/month?year=2026&month=3', $this->headersFor($staff))->assertStatus(403);
        $this->getJson('/api/birthdays/day?year=2026&month=3&day=11', $this->headersFor($staff))->assertStatus(403);
        $this->getJson('/api/birthdays/upcoming?days=7', $this->headersFor($staff))->assertStatus(403);
        $this->patchJson("/api/birthdays/greetings/{$senior->id}", ['year' => 2026, 'greeted' => true], $this->headersFor($staff))->assertStatus(403);
        $this->get('/api/birthdays/export?scope=day&year=2026&month=3&day=11', $this->headersFor($staff))->assertStatus(403);

        // Admin -> 200
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/birthdays/month?year=2026&month=3', $this->headersFor($admin))->assertOk();
        $this->getJson('/api/birthdays/day?year=2026&month=3&day=11', $this->headersFor($admin))->assertOk();
        $this->getJson('/api/birthdays/upcoming?days=7', $this->headersFor($admin))->assertOk();
    }

    public function test_excludes_deceased_inactive_pending_deleted_and_placeholder_dob(): void
    {
        $admin = $this->makeUser('Admin');

        $active = $this->makeSenior(['first_name' => 'ActiveOne', 'date_of_birth' => '1950-03-11', 'status' => 'Active']);
        $this->makeSenior(['first_name' => 'DeceasedOne', 'date_of_birth' => '1948-03-11', 'status' => 'Deceased']);
        $this->makeSenior(['first_name' => 'InactiveOne', 'date_of_birth' => '1949-03-11', 'status' => 'Inactive']);
        $this->makeSenior(['first_name' => 'PendingOne', 'date_of_birth' => '1951-03-11', 'status' => 'Pending']);
        $this->makeSenior(['first_name' => 'PlaceholderOne', 'date_of_birth' => Senior::PLACEHOLDER_DATE_OF_BIRTH, 'status' => 'Active']);

        $deleted = $this->makeSenior(['first_name' => 'DeletedOne', 'date_of_birth' => '1952-03-11', 'status' => 'Active']);
        $deleted->delete();

        $deceasedVacancySenior = $this->makeSenior(['first_name' => 'VacancyDeceased', 'date_of_birth' => '1947-03-11', 'status' => 'Active']);
        OscaIdVacancy::create([
            'osca_id' => 'VAC-999',
            'senior_id' => $deceasedVacancySenior->id,
            'past_holder_name' => $deceasedVacancySenior->full_name,
            'reason' => OscaIdVacancy::REASON_DECEASED,
            'vacated_at' => now(),
        ]);

        $monthRes = $this->getJson('/api/birthdays/month?year=2026&month=3', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertSame(1, $monthRes['days']['11']);
        $this->assertSame(1, $monthRes['summary']['totalBirthdays']);

        $dayRes = $this->getJson('/api/birthdays/day?year=2026&month=3&day=11', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertSame(1, $dayRes['totalCount']);
        $this->assertSame($active->id, $dayRes['seniors'][0]['id']);
    }

    public function test_feb_29_birthdays_appear_on_feb_28_in_non_leap_years_and_feb_29_in_leap_years(): void
    {
        $admin = $this->makeUser('Admin');

        $feb28Senior = $this->makeSenior(['first_name' => 'Regular', 'last_name' => 'Feb28', 'date_of_birth' => '1952-02-28']);
        $feb29Senior = $this->makeSenior(['first_name' => 'Leaper', 'last_name' => 'Feb29', 'date_of_birth' => '1956-02-29']);

        // 2026 is a non-leap year: Feb 29 should fold into Feb 28
        $nonLeapMonth = $this->getJson('/api/birthdays/month?year=2026&month=2', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertFalse($nonLeapMonth['isLeapYear']);
        $this->assertSame(2, $nonLeapMonth['days']['28']);
        $this->assertArrayNotHasKey('29', $nonLeapMonth['days']);
        $this->assertSame(1, $nonLeapMonth['leapDayObservedOnFeb28Count']);

        $nonLeapDay28 = $this->getJson('/api/birthdays/day?year=2026&month=2&day=28', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertSame(2, $nonLeapDay28['totalCount']);
        $byId = collect($nonLeapDay28['seniors'])->keyBy('id');
        $this->assertFalse($byId[$feb28Senior->id]['isLeapDayObservedOnFeb28']);
        $this->assertTrue($byId[$feb29Senior->id]['isLeapDayObservedOnFeb28']);
        $this->assertSame('Feb 29', $byId[$feb29Senior->id]['birthMonthDay']);
        $this->assertSame(70, $byId[$feb29Senior->id]['turningAge']);
        $this->assertArrayNotHasKey('milestone', $byId[$feb29Senior->id]);

        // 2028 is a leap year: Feb 29 stays strictly on Feb 29
        $leapMonth = $this->getJson('/api/birthdays/month?year=2028&month=2', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertTrue($leapMonth['isLeapYear']);
        $this->assertSame(1, $leapMonth['days']['28']);
        $this->assertSame(1, $leapMonth['days']['29']);
        $this->assertSame(0, $leapMonth['leapDayObservedOnFeb28Count']);

        $leapDay29 = $this->getJson('/api/birthdays/day?year=2028&month=2&day=29', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertSame(1, $leapDay29['totalCount']);
        $this->assertSame($feb29Senior->id, $leapDay29['seniors'][0]['id']);
        $this->assertTrue($leapDay29['seniors'][0]['isLeapDayBirthday']);
        $this->assertFalse($leapDay29['seniors'][0]['isLeapDayObservedOnFeb28']);
        $this->assertSame(72, $leapDay29['seniors'][0]['turningAge']);
    }

    public function test_seeder_provides_30_plus_celebrants_on_march_11_with_pagination_filters_sort_and_privacy_masking(): void
    {
        $admin = $this->makeUser('Admin');
        $this->seed(BirthdayCalendarSeeder::class);

        // Month query for March 2026
        $monthRes = $this->getJson('/api/birthdays/month?year=2026&month=3', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertGreaterThanOrEqual(32, $monthRes['days']['11']);
        $this->assertSame(11, $monthRes['summary']['busiestDay']['day']);
        $this->assertGreaterThanOrEqual(102, $monthRes['summary']['oldestCelebrant']['turningAge']);
        $this->assertArrayNotHasKey('milestoneCount', $monthRes['summary']);

        // Paginated day query (12 per page)
        $page1 = $this->getJson('/api/birthdays/day?year=2026&month=3&day=11&page=1&per_page=12&sort=name_asc', $this->headersFor($admin))
            ->assertOk()
            ->json();

        $this->assertSame(32, $page1['totalCount']);
        $this->assertSame(12, count($page1['seniors']));
        $this->assertSame(3, $page1['pagination']['lastPage']);

        // Privacy masking check — sensitive PII must not be exposed
        $sample = $page1['seniors'][0];
        $this->assertArrayNotHasKey('contact_number', $sample);
        $this->assertArrayNotHasKey('contactNumber', $sample);
        $this->assertArrayNotHasKey('street_address', $sample);
        $this->assertArrayNotHasKey('streetAddress', $sample);
        $this->assertArrayNotHasKey('rrn', $sample);
        $this->assertArrayNotHasKey('national_id', $sample);
        $this->assertTrue($sample['hasContact']);
        $this->assertMatchesRegularExpression('/^\d{4}-\*+-\d{2}$/', $sample['maskedContact']);

        // Search by OSCA ID
        $searchRes = $this->getJson('/api/birthdays/day?year=2026&month=3&day=11&search=BCAL-M11-015', $this->headersFor($admin))
            ->assertOk()
            ->json();
        $this->assertSame(1, $searchRes['filteredCount']);
        $this->assertSame(101, $searchRes['seniors'][0]['turningAge']);

        // Age bracket + sex filter
        $filtered = $this->getJson('/api/birthdays/day?year=2026&month=3&day=11&age_bracket=80%2B&sex=Female&sort=age_desc', $this->headersFor($admin))
            ->assertOk()
            ->json();
        $this->assertGreaterThan(0, $filtered['filteredCount']);
        $prevAge = PHP_INT_MAX;
        foreach ($filtered['seniors'] as $s) {
            $this->assertGreaterThanOrEqual(80, $s['turningAge']);
            $this->assertSame('Female', $s['sex']);
            $this->assertLessThanOrEqual($prevAge, $s['turningAge']);
            $prevAge = $s['turningAge'];
        }
    }

    public function test_upcoming_birthdays_and_greeting_tracking_and_excel_export(): void
    {
        $admin = $this->makeUser('Admin');
        $today = Carbon::now('Asia/Manila')->startOfDay();

        $todaySenior = $this->makeSenior([
            'first_name' => 'TodayStar',
            'date_of_birth' => $today->copy()->subYears(80)->format('Y-m-d'),
        ]);
        $nextWeekSenior = $this->makeSenior([
            'first_name' => 'NextWeek',
            'date_of_birth' => $today->copy()->addDays(5)->subYears(70)->format('Y-m-d'),
        ]);
        $laterMonthSenior = $this->makeSenior([
            'first_name' => 'LaterMonth',
            'date_of_birth' => $today->copy()->addDays(20)->subYears(65)->format('Y-m-d'),
        ]);

        // Next 7 days includes today + +5 days, excludes +20 days
        $up7 = $this->getJson('/api/birthdays/upcoming?days=7', $this->headersFor($admin))
            ->assertOk()
            ->json();
        $ids7 = collect($up7['groups'])->flatMap(fn ($g) => collect($g['seniors'])->pluck('id'))->all();
        $this->assertContains($todaySenior->id, $ids7);
        $this->assertContains($nextWeekSenior->id, $ids7);
        $this->assertNotContains($laterMonthSenior->id, $ids7);

        // Next 30 days includes all three
        $up30 = $this->getJson('/api/birthdays/upcoming?days=30', $this->headersFor($admin))
            ->assertOk()
            ->json();
        $ids30 = collect($up30['groups'])->flatMap(fn ($g) => collect($g['seniors'])->pluck('id'))->all();
        $this->assertContains($laterMonthSenior->id, $ids30);

        // Greeting & gift toggle persistence per year
        $this->patchJson(
            "/api/birthdays/greetings/{$todaySenior->id}",
            ['year' => $today->year, 'greeted' => true, 'gift_given' => true],
            $this->headersFor($admin)
        )->assertOk()
            ->assertJsonPath('greeting.greeted', true)
            ->assertJsonPath('greeting.giftGiven', true);

        $dayCheck = $this->getJson(
            "/api/birthdays/day?year={$today->year}&month={$today->month}&day={$today->day}",
            $this->headersFor($admin)
        )->assertOk()->json();

        $this->assertSame(1, $dayCheck['greetedCount']);
        $this->assertSame(1, $dayCheck['giftGivenCount']);
        $this->assertTrue($dayCheck['seniors'][0]['greeting']['greeted']);
        $this->assertTrue($dayCheck['seniors'][0]['greeting']['giftGiven']);

        // Excel export for day & month (Masterlist structure + Senior-Birthdays filename)
        $dayExport = $this->get(
            "/api/birthdays/export?scope=day&year={$today->year}&month={$today->month}&day={$today->day}",
            $this->headersFor($admin)
        );
        $dayExport->assertOk();
        $this->assertStringContainsString('spreadsheetml', (string) $dayExport->headers->get('Content-Type'));
        $this->assertStringContainsString('Senior-Birthdays-', (string) $dayExport->headers->get('Content-Disposition'));

        $monthExport = $this->get(
            "/api/birthdays/export?scope=month&year={$today->year}&month={$today->month}",
            $this->headersFor($admin)
        );
        $monthExport->assertOk();
        $this->assertStringContainsString('spreadsheetml', (string) $monthExport->headers->get('Content-Type'));
        $this->assertStringContainsString('Senior-Birthdays-', (string) $monthExport->headers->get('Content-Disposition'));

        // Verify the exported Excel sheet includes the SIGNATURE column (column U) with blank signing cells
        $tmpFile = tempnam(sys_get_temp_dir(), 'bday_export_');
        file_put_contents($tmpFile, $dayExport->getFile()->getContent());
        try {
            $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($tmpFile);
            $sheet = $spreadsheet->getActiveSheet();
            $this->assertSame('DATE REGISTERED', $sheet->getCell('T7')->getValue());
            $this->assertSame('SIGNATURE', $sheet->getCell('U7')->getValue());
            $this->assertSame('', (string) $sheet->getCell('U8')->getValue());
            $this->assertStringContainsString('TOTAL SENIORS: 1', (string) $sheet->getCell('A9')->getValue());
        } finally {
            @unlink($tmpFile);
        }

        // JSON print preview includes exact Masterlist/ReportView columns & admin metadata
        $preview = $this->getJson(
            "/api/birthdays/export?scope=month&format=json&year={$today->year}&month={$today->month}",
            $this->headersFor($admin)
        )->assertOk()->json();
        $this->assertSame($admin->name, $preview['generatedBy']);
        $this->assertArrayHasKey('maskedAddress', $preview['records'][0]);
        $this->assertArrayHasKey('pensionStatus', $preview['records'][0]);
        $this->assertArrayNotHasKey('milestone', $preview['records'][0]);
    }
}

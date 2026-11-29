<?php

namespace Tests\Feature;

use App\Models\OscaIdVacancy;
use App\Models\Senior;
use App\Services\Senior\StatisticsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class StatisticsServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
    }

    private function createSenior(array $overrides = []): Senior
    {
        return Senior::create(array_merge([
            'osca_id' => 'OSCA-' . uniqid(),
            'first_name' => 'Test',
            'middle_name' => '',
            'last_name' => 'Senior',
            'date_of_birth' => '1950-05-15',
            'age' => 76,
            'sex' => 'Male',
            'barangay' => 'Anibong',
            'street_address' => '123 St',
            'status' => 'Active',
        ], $overrides));
    }

    public function test_peak_ages_ranks_highest_count_first_rather_than_youngest_ages(): void
    {
        // Create 12 distinct younger ages (ages 60..71, count=1 each)
        for ($i = 0; $i < 12; $i++) {
            $dob = Carbon::today()->subYears(60 + $i)->subDays(5)->toDateString();
            $this->createSenior([
                'date_of_birth' => $dob,
                'age' => 60 + $i,
            ]);
        }

        // Create 4 seniors aged 78 and 3 seniors aged 82
        $dob78 = Carbon::today()->subYears(78)->subDays(5)->toDateString();
        for ($i = 0; $i < 4; $i++) {
            $this->createSenior(['date_of_birth' => $dob78, 'age' => 78]);
        }

        $dob82 = Carbon::today()->subYears(82)->subDays(5)->toDateString();
        for ($i = 0; $i < 3; $i++) {
            $this->createSenior(['date_of_birth' => $dob82, 'age' => 82]);
        }

        $stats = app(StatisticsService::class)->get();
        $topAges = collect($stats['topAges'])->values();

        $this->assertCount(10, $topAges);
        $this->assertSame(78, $topAges[0]['age']);
        $this->assertSame(4, $topAges[0]['count']);
        $this->assertSame(82, $topAges[1]['age']);
        $this->assertSame(3, $topAges[1]['count']);
    }

    public function test_barangay_filter_isolates_deceased_vacancies_and_monthly_series(): void
    {
        $year = Carbon::today()->year;

        $anibongDeceased = $this->createSenior([
            'barangay' => 'Anibong',
            'status' => 'Deceased',
            'osca_id' => 'AN-1001',
        ]);
        OscaIdVacancy::create([
            'osca_id' => 'AN-1001',
            'senior_id' => $anibongDeceased->id,
            'past_holder_name' => 'Anibong Holder',
            'reason' => OscaIdVacancy::REASON_DECEASED,
            'vacated_at' => "$year-03-10 10:00:00",
        ]);

        $binanDeceased = $this->createSenior([
            'barangay' => 'Binan',
            'status' => 'Deceased',
            'osca_id' => 'BN-2001',
        ]);
        OscaIdVacancy::create([
            'osca_id' => 'BN-2001',
            'senior_id' => $binanDeceased->id,
            'past_holder_name' => 'Binan Holder',
            'reason' => OscaIdVacancy::REASON_DECEASED,
            'vacated_at' => "$year-05-12 10:00:00",
        ]);

        // Add pending and centenarian records in Anibong in March
        $pending = $this->createSenior([
            'barangay' => 'Anibong',
            'status' => 'Pending',
            'osca_id' => null,
        ]);
        Senior::whereKey($pending->id)->update(['created_at' => "$year-03-04 09:00:00"]);

        $centenarian = $this->createSenior([
            'barangay' => 'Anibong',
            'status' => 'Active',
            'date_of_birth' => Carbon::today()->subYears(102)->subDays(2)->toDateString(),
            'age' => 102,
        ]);
        Senior::whereKey($centenarian->id)->update(['created_at' => "$year-03-08 09:00:00"]);

        $stats = app(StatisticsService::class)->get('Anibong', (string) $year);

        $this->assertSame(1, $stats['deceased']);
        $this->assertSame(1, $stats['pending']);
        $this->assertSame(1, $stats['centenarians']);

        $march = collect($stats['monthlyStats'])->firstWhere('name', 'Mar');
        $may = collect($stats['monthlyStats'])->firstWhere('name', 'May');
        $dec = collect($stats['monthlyStats'])->firstWhere('name', 'Dec');

        $this->assertSame(1, $march['deceased']);
        $this->assertSame(0, $may['deceased']);
        $this->assertSame(1, $march['pending']);
        $this->assertSame(1, $march['centenarians']);
        $this->assertSame(1, $dec['centenarians']);
    }

    public function test_heatmap_excludes_blank_barangays_and_counts_active_sex_totals(): void
    {
        $this->createSenior(['barangay' => 'Anibong', 'sex' => 'Male']);
        $this->createSenior(['barangay' => 'Anibong', 'sex' => 'Female']);
        $this->createSenior(['barangay' => '', 'sex' => 'Female']);

        $stats = app(StatisticsService::class)->get();

        $genders = collect($stats['genders'])->keyBy('name');
        $this->assertSame(1, $genders['Male']['value']);
        $this->assertSame(2, $genders['Female']['value']);

        $barangayNames = collect($stats['allBarangayStats'])->pluck('name')->all();
        $this->assertSame(['Anibong'], $barangayNames);
    }
}

<?php

namespace Database\Seeders;

use App\Models\Senior;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

/**
 * Deterministic, idempotent test/demo dataset for the Senior Birthday Calendar:
 *  - 32 active seniors sharing March 11 (tests 30+ celebrants, pagination, milestones 70/80/90/100+)
 *  - 3 active seniors born on February 29 (tests leap-year & Feb 28 non-leap-year observation)
 *  - 6 active seniors across Today .. +28 days in Asia/Manila (tests Today & Upcoming 7/30 panels)
 *  - 2 excluded records on March 11 (Deceased + Inactive) to verify active-only filtering
 */
class BirthdayCalendarSeeder extends Seeder
{
    public function run(): void
    {
        $password = Hash::make('password123');
        $today = Carbon::now('Asia/Manila')->startOfDay();

        $barangays = [
            'Anibong',
            'Biñan',
            'Buboy',
            'Cabanbanan',
            'Calusiche',
            'Dingin',
            'Lambac',
            'Layugan',
            'Magdapio',
            'Maulawin',
            'Pinagsanjan',
            'Poblacion I (Barangay I)',
            'Poblacion II (Barangay II)',
            'Sabang',
            'Sampaloc',
            'San Isidro',
        ];

        $march11Fixtures = [
            ['Lucita', 'Gandalera', 'Abad', 'Female', 1952],        // 74
            ['Mercedita', 'Villanueva', 'Abinsay', 'Female', 1945], // 81
            ['Helen', 'Peñafiel', 'Activa', 'Female', 1961],        // 65
            ['Arnel', 'Zalameda', 'Agawin', 'Male', 1962],          // 64
            ['Jimmy', 'Enriquez', 'Almontero', 'Male', 1956],       // 70 (Milestone)
            ['Jesus', 'Ortiz', 'Banzuela', 'Male', 1957],           // 69
            ['Norlito', 'Mendoza', 'Basa', 'Male', 1959],           // 67
            ['Marcelino', 'Cortez', 'Buenaflor', 'Male', 1951],     // 75
            ['Bella', 'Zaguirre', 'Caballero', 'Female', 1939],     // 87
            ['Amparo', 'Camacho', 'Dalosa', 'Male', 1934],          // 92
            ['Efren', 'Tanyag', 'Dave', 'Male', 1954],              // 72
            ['Crispina', 'Mendoza', 'Desalisa', 'Female', 1965],    // 61
            ['Remedios', 'Santos', 'Escobar', 'Female', 1946],      // 80 (Milestone)
            ['Roberto', 'Reyes', 'Fajardo', 'Male', 1936],          // 90 (Milestone)
            ['Teresita', 'Cruz', 'Gomez', 'Female', 1925],          // 101 (Centenarian Milestone)
            ['Ernesto', 'Bautista', 'Hernandez', 'Male', 1948],     // 78
            ['Natividad', 'Ocampo', 'Ignacio', 'Female', 1955],     // 71
            ['Danilo', 'Garcia', 'Javier', 'Male', 1960],           // 66
            ['Lourdes', 'Aquino', 'Katigbak', 'Female', 1943],      // 83
            ['Rodolfo', 'Ramos', 'Lacson', 'Male', 1950],           // 76
            ['Corazon', 'Mendoza', 'Magbanua', 'Female', 1956],     // 70 (Milestone)
            ['Arturo', 'Villanueva', 'Navarro', 'Male', 1946],      // 80 (Milestone)
            ['Evelyn', 'Torres', 'Ocampo', 'Female', 1963],         // 63
            ['Francisco', 'Flores', 'Panganiban', 'Male', 1941],    // 85
            ['Estrella', 'Castro', 'Quijano', 'Female', 1953],      // 73
            ['Vicente', 'Rivera', 'Rosario', 'Male', 1958],         // 68
            ['Milagros', 'Soriano', 'Salazar', 'Female', 1936],     // 90 (Milestone)
            ['Eduardo', 'De Leon', 'Tolentino', 'Male', 1949],      // 77
            ['Rosario', 'Pascual', 'Umali', 'Female', 1964],        // 62
            ['Benjamin', 'Valdez', 'Velasco', 'Male', 1942],        // 84
            ['Zenaida', 'Marquez', 'Yabut', 'Female', 1924],        // 102 (Centenarian Milestone)
            ['Alfredo', 'Dizon', 'Zamora', 'Male', 1952],           // 74
        ];

        foreach ($march11Fixtures as $index => [$first, $middle, $last, $sex, $birthYear]) {
            $num = str_pad((string) ($index + 1), 3, '0', STR_PAD_LEFT);
            $dob = sprintf('%04d-03-11', $birthYear);

            Senior::updateOrCreate(
                ['osca_id' => "BCAL-M11-{$num}"],
                [
                    'first_name' => $first,
                    'middle_name' => $middle,
                    'last_name' => $last,
                    'date_of_birth' => $dob,
                    'age' => max(60, (int) $today->year - $birthYear),
                    'sex' => $sex,
                    'pension_status' => 'Indigent',
                    'barangay' => $barangays[$index % count($barangays)],
                    'street_address' => ($index + 10) . ' Rizal St.',
                    'contact_number' => '0917' . str_pad((string) (1000000 + $index * 137), 7, '0', STR_PAD_LEFT),
                    'status' => 'Active',
                    'password' => $password,
                ]
            );
        }

        // 3 active seniors born on February 29 (leap day)
        $leapDayFixtures = [
            ['BCAL-L29-001', 'Gregorio', 'Santos', 'Alvarez', 'Male', 1944, 'Poblacion I (Barangay I)'],
            ['BCAL-L29-002', 'Fe', 'Reyes', 'Bautista', 'Female', 1948, 'Pinagsanjan'],
            ['BCAL-L29-003', 'Leonor', 'Cruz', 'Domingo', 'Female', 1956, 'Maulawin'], // 70 in 2026
        ];

        foreach ($leapDayFixtures as $idx => [$oscaId, $first, $middle, $last, $sex, $birthYear, $brgy]) {
            Senior::updateOrCreate(
                ['osca_id' => $oscaId],
                [
                    'first_name' => $first,
                    'middle_name' => $middle,
                    'last_name' => $last,
                    'date_of_birth' => sprintf('%04d-02-29', $birthYear),
                    'age' => max(60, (int) $today->year - $birthYear),
                    'sex' => $sex,
                    'pension_status' => 'Local Social Pensioner',
                    'barangay' => $brgy,
                    'street_address' => ($idx + 1) . ' Leap Ave.',
                    'contact_number' => '091855500' . ($idx + 10),
                    'status' => 'Active',
                    'password' => $password,
                ]
            );
        }

        // 6 active seniors across Today .. +28 days (Asia/Manila) for Upcoming panel
        $upcomingOffsets = [
            ['BCAL-UPC-001', 'Aurora', 'Mendoza', 'Mercado', 'Female', 0, 80, 'San Isidro'],
            ['BCAL-UPC-002', 'Teodoro', 'Ramos', 'Pineda', 'Male', 1, 70, 'Sabang'],
            ['BCAL-UPC-003', 'Clarita', 'Ocampo', 'Serrano', 'Female', 3, 74, 'Dingin'],
            ['BCAL-UPC-004', 'Ramon', 'Torres', 'Villacorta', 'Male', 6, 90, 'Lambac'],
            ['BCAL-UPC-005', 'Erlinda', 'Castro', 'Cordero', 'Female', 14, 100, 'Layugan'],
            ['BCAL-UPC-006', 'Nestor', 'Flores', 'Manalo', 'Male', 24, 67, 'Anibong'],
        ];

        foreach ($upcomingOffsets as $idx => [$oscaId, $first, $middle, $last, $sex, $offsetDays, $targetAge, $brgy]) {
            $targetDate = $today->copy()->addDays($offsetDays);
            $birthYear = (int) $targetDate->year - $targetAge;
            // Avoid invalid Feb 29 if birthYear isn't leap
            $dobMonth = (int) $targetDate->month;
            $dobDay = (int) $targetDate->day;
            if ($dobMonth === 2 && $dobDay === 29 && !Carbon::create($birthYear, 1, 1)->isLeapYear()) {
                $dobDay = 28;
            }
            $dob = sprintf('%04d-%02d-%02d', $birthYear, $dobMonth, $dobDay);

            Senior::updateOrCreate(
                ['osca_id' => $oscaId],
                [
                    'first_name' => $first,
                    'middle_name' => $middle,
                    'last_name' => $last,
                    'date_of_birth' => $dob,
                    'age' => $targetAge,
                    'sex' => $sex,
                    'pension_status' => 'Pensioner',
                    'barangay' => $brgy,
                    'street_address' => ($idx + 20) . ' Mabini St.',
                    'contact_number' => '091922200' . ($idx + 10),
                    'status' => 'Active',
                    'password' => $password,
                ]
            );
        }

        // 2 excluded seniors on March 11 (Deceased + Inactive) to verify exclusions
        Senior::updateOrCreate(
            ['osca_id' => 'BCAL-EXCL-001'],
            [
                'first_name' => 'Deceased',
                'last_name' => 'Sample',
                'date_of_birth' => '1945-03-11',
                'age' => 81,
                'sex' => 'Male',
                'pension_status' => 'Indigent',
                'barangay' => 'Anibong',
                'street_address' => '1 Excluded St.',
                'status' => 'Deceased',
                'password' => $password,
            ]
        );

        Senior::updateOrCreate(
            ['osca_id' => 'BCAL-EXCL-002'],
            [
                'first_name' => 'Inactive',
                'last_name' => 'Transferred',
                'date_of_birth' => '1950-03-11',
                'age' => 76,
                'sex' => 'Female',
                'pension_status' => 'Indigent',
                'barangay' => 'Sabang',
                'street_address' => '2 Excluded St.',
                'status' => 'Inactive',
                'password' => $password,
            ]
        );
    }
}

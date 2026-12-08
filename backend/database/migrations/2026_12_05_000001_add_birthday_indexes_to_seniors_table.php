<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add efficient birthday lookup indexes on seniors.
     *
     * On MySQL/MariaDB, stored generated columns (birth_month, birth_day) let
     * grouped month queries and day lookups satisfy WHERE/GROUP BY via a
     * composite index instead of scanning every date_of_birth row.
     * On SQLite (used by PHPUnit), we fall back to a composite (status, date_of_birth) index.
     */
    public function up(): void
    {
        $driver = DB::connection()->getDriverName();

        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            if (!Schema::hasColumn('seniors', 'birth_month')) {
                try {
                    DB::statement('ALTER TABLE seniors ADD COLUMN birth_month TINYINT UNSIGNED GENERATED ALWAYS AS (MONTH(date_of_birth)) STORED');
                } catch (\Throwable $e) {
                    // Fallback to virtual if stored is unavailable
                    try {
                        DB::statement('ALTER TABLE seniors ADD COLUMN birth_month TINYINT UNSIGNED GENERATED ALWAYS AS (MONTH(date_of_birth)) VIRTUAL');
                    } catch (\Throwable $inner) {
                        // Skip cleanly if DB does not support generated columns
                    }
                }
            }

            if (!Schema::hasColumn('seniors', 'birth_day')) {
                try {
                    DB::statement('ALTER TABLE seniors ADD COLUMN birth_day TINYINT UNSIGNED GENERATED ALWAYS AS (DAY(date_of_birth)) STORED');
                } catch (\Throwable $e) {
                    try {
                        DB::statement('ALTER TABLE seniors ADD COLUMN birth_day TINYINT UNSIGNED GENERATED ALWAYS AS (DAY(date_of_birth)) VIRTUAL');
                    } catch (\Throwable $inner) {
                        // Skip cleanly if DB does not support generated columns
                    }
                }
            }

            if (Schema::hasColumn('seniors', 'birth_month') && Schema::hasColumn('seniors', 'birth_day')) {
                $this->addMysqlIndexIfMissing('seniors', 'seniors_status_birth_month_day_index', function () {
                    Schema::table('seniors', function (Blueprint $table) {
                        $table->index(['status', 'birth_month', 'birth_day'], 'seniors_status_birth_month_day_index');
                    });
                });
            }

            $this->addMysqlIndexIfMissing('seniors', 'seniors_status_dob_index', function () {
                Schema::table('seniors', function (Blueprint $table) {
                    $table->index(['status', 'date_of_birth'], 'seniors_status_dob_index');
                });
            });
        } else {
            // SQLite / PostgreSQL
            try {
                Schema::table('seniors', function (Blueprint $table) {
                    $table->index(['status', 'date_of_birth'], 'seniors_status_dob_index');
                });
            } catch (\Throwable $e) {
                // Index already exists
            }
        }
    }

    public function down(): void
    {
        $driver = DB::connection()->getDriverName();

        try {
            Schema::table('seniors', function (Blueprint $table) {
                $table->dropIndex('seniors_status_dob_index');
            });
        } catch (\Throwable $e) {
        }

        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            try {
                Schema::table('seniors', function (Blueprint $table) {
                    $table->dropIndex('seniors_status_birth_month_day_index');
                });
            } catch (\Throwable $e) {
            }

            Schema::table('seniors', function (Blueprint $table) {
                if (Schema::hasColumn('seniors', 'birth_day')) {
                    $table->dropColumn('birth_day');
                }
                if (Schema::hasColumn('seniors', 'birth_month')) {
                    $table->dropColumn('birth_month');
                }
            });
        }
    }

    private function addMysqlIndexIfMissing(string $table, string $indexName, callable $creator): void
    {
        try {
            $exists = DB::selectOne(
                'SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1',
                [$table, $indexName]
            );
            if (!$exists) {
                $creator();
            }
        } catch (\Throwable $e) {
        }
    }
};

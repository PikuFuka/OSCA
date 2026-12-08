<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (Schema::hasTable('users') && !Schema::hasColumn('users', 'theme_preference')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('theme_preference', 16)->default('system')->after('force_password_change');
            });
        }

        if (Schema::hasTable('seniors') && !Schema::hasColumn('seniors', 'theme_preference')) {
            Schema::table('seniors', function (Blueprint $table) {
                $table->string('theme_preference', 16)->default('system')->after('force_password_change');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('users') && Schema::hasColumn('users', 'theme_preference')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('theme_preference');
            });
        }

        if (Schema::hasTable('seniors') && Schema::hasColumn('seniors', 'theme_preference')) {
            Schema::table('seniors', function (Blueprint $table) {
                $table->dropColumn('theme_preference');
            });
        }
    }
};

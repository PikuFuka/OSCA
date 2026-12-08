<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('birthday_greetings')) {
            Schema::create('birthday_greetings', function (Blueprint $table) {
                $table->id();
                $table->foreignId('senior_id')->constrained('seniors')->cascadeOnDelete();
                $table->unsignedSmallInteger('year');
                $table->boolean('greeted')->default(false);
                $table->boolean('gift_given')->default(false);
                $table->string('notes', 255)->nullable();
                $table->foreignId('greeted_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('greeted_at')->nullable();
                $table->timestamps();

                $table->unique(['senior_id', 'year'], 'birthday_greetings_senior_year_unique');
                $table->index(['year', 'greeted'], 'birthday_greetings_year_greeted_index');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('birthday_greetings');
    }
};

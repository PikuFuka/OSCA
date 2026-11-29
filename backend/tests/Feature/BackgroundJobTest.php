<?php

namespace Tests\Feature;

use App\Models\BackgroundJob;
use App\Models\Senior;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Tests\TestCase;

class BackgroundJobTest extends TestCase
{
    use RefreshDatabase;

    private array $cleanupPaths = [];

    protected function tearDown(): void
    {
        foreach ($this->cleanupPaths as $path) {
            if (Storage::disk('local')->exists($path)) {
                Storage::disk('local')->delete($path);
            }
        }
        parent::tearDown();
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'name' => "Job {$role}",
            'email' => 'job-' . strtolower($role) . '-' . uniqid() . '@example.com',
            'password' => 'password123',
            'role' => $role,
        ]);
    }

    private function makeSenior(string $barangay = 'Anibong'): Senior
    {
        return Senior::create([
            'osca_id' => 'OSCA-' . uniqid(),
            'first_name' => 'Maria',
            'last_name' => 'Santos',
            'date_of_birth' => '1958-05-10',
            'age' => 68,
            'sex' => 'Female',
            'barangay' => $barangay,
            'street_address' => '123 Main St',
            'status' => 'Active',
            'password' => 'password123',
        ]);
    }

    private function headers($model): array
    {
        // Reset cached Sanctum guard user when switching actors within one test
        $this->app['auth']->forgetGuards();
        return ['Authorization' => 'Bearer ' . $model->createToken('test')->plainTextToken];
    }

    public function test_async_report_export_creates_job_and_downloads_xlsx(): void
    {
        $staff = $this->makeUser('Staff');
        $this->makeSenior('Anibong');

        $response = $this->getJson(
            '/api/reports/senior-citizens?async=1&barangay=Anibong',
            $this->headers($staff)
        );

        $response->assertStatus(202)
            ->assertJsonPath('queued', true)
            ->assertJsonPath('job.type', BackgroundJob::TYPE_REPORT_EXPORT)
            ->assertJsonPath('job.status', BackgroundJob::STATUS_COMPLETED)
            ->assertJsonPath('job.downloadable', true);

        $jobId = $response->json('job.id');
        $job = BackgroundJob::findOrFail($jobId);
        $this->cleanupPaths[] = $job->file_path;

        // List endpoint includes the user's job
        $this->getJson('/api/jobs', $this->headers($staff))
            ->assertOk()
            ->assertJsonFragment(['id' => $jobId]);

        // Show endpoint returns job metadata
        $this->getJson("/api/jobs/{$jobId}", $this->headers($staff))
            ->assertOk()
            ->assertJsonPath('data.status', BackgroundJob::STATUS_COMPLETED);

        // Download endpoint streams a valid Excel workbook
        $download = $this->get("/api/jobs/{$jobId}/download", $this->headers($staff));
        $download->assertOk();
        $download->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $reader = IOFactory::createReader('Xlsx');
        $reader->setReadDataOnly(true);
        $book = $reader->load($download->getFile()->getRealPath());
        $this->assertContains('Masterlist - Anibong', $book->getSheetNames());

        // Dismissing deletes both DB record and file
        $this->deleteJson("/api/jobs/{$jobId}", [], $this->headers($staff))
            ->assertOk()
            ->assertJsonPath('deleted', true);

        $this->assertNull(BackgroundJob::find($jobId));
        $this->assertFalse(Storage::disk('local')->exists($job->file_path));
    }

    public function test_async_backup_export_is_admin_only_and_produces_sql_file(): void
    {
        $admin = $this->makeUser('Admin');
        $staff = $this->makeUser('Staff');
        $this->makeSenior('Anibong');

        $this->getJson('/api/backup/export?async=1', $this->headers($staff))
            ->assertForbidden();

        $response = $this->getJson('/api/backup/export?async=1', $this->headers($admin));
        $response->assertStatus(202)
            ->assertJsonPath('queued', true)
            ->assertJsonPath('job.type', BackgroundJob::TYPE_BACKUP_EXPORT)
            ->assertJsonPath('job.status', BackgroundJob::STATUS_COMPLETED)
            ->assertJsonPath('job.downloadable', true);

        $jobId = $response->json('job.id');
        $job = BackgroundJob::findOrFail($jobId);
        $this->cleanupPaths[] = $job->file_path;

        $download = $this->get("/api/jobs/{$jobId}/download", $this->headers($admin));
        $download->assertOk();
        $download->assertHeader('Content-Type', 'application/sql');
        $content = file_get_contents($download->getFile()->getRealPath());
        $this->assertStringContainsString('OSCA System Database Backup', $content);
    }

    public function test_users_cannot_access_other_users_jobs_and_seniors_are_blocked(): void
    {
        $owner = $this->makeUser('Staff');
        $otherStaff = $this->makeUser('Staff');
        $senior = $this->makeSenior();

        $response = $this->getJson('/api/reports/senior-citizens?async=1', $this->headers($owner));
        $response->assertStatus(202);
        $jobId = $response->json('job.id');
        $job = BackgroundJob::findOrFail($jobId);
        $this->cleanupPaths[] = $job->file_path;

        // Another staff user cannot view, download, or delete owner's job
        $this->getJson("/api/jobs/{$jobId}", $this->headers($otherStaff))->assertForbidden();
        $this->get("/api/jobs/{$jobId}/download", $this->headers($otherStaff))->assertForbidden();
        $this->deleteJson("/api/jobs/{$jobId}", [], $this->headers($otherStaff))->assertForbidden();

        // Senior tokens are rejected on all /api/jobs endpoints
        $this->getJson('/api/jobs', $this->headers($senior))->assertForbidden();
        $this->getJson("/api/jobs/{$jobId}", $this->headers($senior))->assertForbidden();
    }
}

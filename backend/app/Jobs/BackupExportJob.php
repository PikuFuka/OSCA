<?php

namespace App\Jobs;

use App\Models\ActivityLog;
use App\Models\BackgroundJob;
use App\Services\Backup\BackupService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Throwable;

class BackupExportJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 600;
    public int $tries = 2;

    public function __construct(
        public int $userId,
        public string $filename,
        public ?string $jobId = null,
        public ?string $ipAddress = null
    ) {}

    public function handle(): void
    {
        $record = $this->jobId ? BackgroundJob::find($this->jobId) : null;
        $record?->markProcessing(25, 'Exporting database tables...');

        try {
            $service = app(BackupService::class);
            $relativePath = $service->exportToFile($this->filename);

            ActivityLog::create([
                'user_id' => $this->userId,
                'action' => 'DATABASE_EXPORT',
                'target_type' => 'System',
                'target_id' => null,
                'details' => ['filename' => $this->filename, 'async' => true],
                'ip_address' => $this->ipAddress,
            ]);

            $record?->markCompleted(
                $relativePath,
                basename($this->filename),
                'application/sql',
                'Database backup is ready to download.'
            );
        } catch (Throwable $e) {
            Log::error('BackupExportJob failed', [
                'job_id' => $this->jobId,
                'user_id' => $this->userId,
                'error' => $e->getMessage(),
            ]);
            $record?->markFailed('Database backup failed. Please try again.');
            throw $e;
        }
    }

    public function failed(?Throwable $exception): void
    {
        if ($this->jobId) {
            BackgroundJob::find($this->jobId)?->markFailed('Database backup failed. Please try again.');
        }
    }
}

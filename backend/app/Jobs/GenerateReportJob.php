<?php

namespace App\Jobs;

use App\Exports\SeniorReport;
use App\Models\BackgroundJob;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Facades\Excel;
use Throwable;

class GenerateReportJob implements ShouldQueue
{
    use Queueable, InteractsWithQueue, SerializesModels;

    public int $timeout = 600;
    public int $tries = 2;

    public function __construct(
        public ?int $year = null,
        public ?string $barangay = null,
        public int $userId = 0,
        public ?int $minAge = null,
        public ?int $maxAge = null,
        public ?string $category = null,
        public ?string $search = null,
        public ?string $status = null,
        public ?string $sortBy = null,
        public ?string $sortOrder = null,
        public bool $filtered = false,
        public ?string $jobId = null,
        public ?string $downloadFilename = null
    ) {}

    public function handle(): void
    {
        $record = $this->jobId ? BackgroundJob::find($this->jobId) : null;
        $record?->markProcessing(25, 'Compiling statistics and Excel sheets...');

        try {
            $downloadName = $this->downloadFilename ?: $this->defaultDownloadFilename();
            $uniquePrefix = $this->jobId ? substr(str_replace('-', '', $this->jobId), 0, 10) : (string) time();
            $storageFilename = $uniquePrefix . '_' . basename($downloadName);
            $relativePath = 'reports/' . $storageFilename;

            $export = new SeniorReport(
                $this->year,
                $this->barangay,
                'Municipality of Pagsanjan, Province of Laguna',
                'Office of Senior Citizens Affairs (OSCA)',
                $this->minAge,
                $this->maxAge,
                $this->category,
                $this->search,
                $this->status,
                $this->sortBy,
                $this->sortOrder,
                $this->filtered
            );

            Excel::store($export, $relativePath, 'local', \Maatwebsite\Excel\Excel::XLSX);

            if (!Storage::disk('local')->exists($relativePath)) {
                throw new \RuntimeException('Excel workbook was not written to storage.');
            }

            $record?->markCompleted(
                $relativePath,
                $downloadName,
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Excel report is ready to download.'
            );
        } catch (Throwable $e) {
            Log::error('GenerateReportJob failed', [
                'job_id' => $this->jobId,
                'user_id' => $this->userId,
                'error' => $e->getMessage(),
            ]);
            $record?->markFailed('Failed to generate Excel report. Please try again.');
            throw $e;
        }
    }

    public function failed(?Throwable $exception): void
    {
        if ($this->jobId) {
            BackgroundJob::find($this->jobId)?->markFailed('Failed to generate Excel report. Please try again.');
        }
    }

    private function defaultDownloadFilename(): string
    {
        $label = $this->barangay ?? 'All_Barangays';
        $yearLabel = $this->year ?? 'AllTime';
        return 'Senior_Citizens_Report_' . Str::slug($label, '_') . "_{$yearLabel}.xlsx";
    }
}

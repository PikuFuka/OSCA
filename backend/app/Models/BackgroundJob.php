<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class BackgroundJob extends Model
{
    public const STATUS_QUEUED = 'queued';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_FAILED = 'failed';

    public const TYPE_REPORT_EXPORT = 'report_export';
    public const TYPE_BACKUP_EXPORT = 'backup_export';
    public const TYPE_BACKUP_IMPORT = 'backup_import';

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'user_id',
        'type',
        'label',
        'status',
        'progress',
        'message',
        'file_path',
        'file_name',
        'mime_type',
        'error_message',
        'started_at',
        'completed_at',
    ];

    protected $casts = [
        'user_id' => 'integer',
        'progress' => 'integer',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (BackgroundJob $job) {
            if (empty($job->id)) {
                $job->id = (string) Str::uuid();
            }
        });
    }

    public function markProcessing(int $progress = 20, string $message = 'Processing...'): void
    {
        $this->update([
            'status' => self::STATUS_PROCESSING,
            'progress' => max(0, min(99, $progress)),
            'message' => $message,
            'started_at' => $this->started_at ?? now(),
        ]);
    }

    public function markCompleted(
        ?string $filePath = null,
        ?string $fileName = null,
        ?string $mimeType = null,
        string $message = 'Ready to download'
    ): void {
        $this->update([
            'status' => self::STATUS_COMPLETED,
            'progress' => 100,
            'message' => $message,
            'file_path' => $filePath,
            'file_name' => $fileName,
            'mime_type' => $mimeType,
            'error_message' => null,
            'completed_at' => now(),
        ]);
    }

    public function markFailed(string $errorMessage = 'Task failed. Please try again.'): void
    {
        $this->update([
            'status' => self::STATUS_FAILED,
            'message' => $errorMessage,
            'error_message' => $errorMessage,
            'completed_at' => now(),
        ]);
    }

    public function toApiArray(): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'label' => $this->label,
            'status' => $this->status,
            'progress' => (int) $this->progress,
            'message' => $this->message,
            'fileName' => $this->file_name,
            'downloadable' => $this->status === self::STATUS_COMPLETED && !empty($this->file_path),
            'errorMessage' => $this->error_message,
            'createdAt' => $this->created_at?->toIso8601String(),
            'startedAt' => $this->started_at?->toIso8601String(),
            'completedAt' => $this->completed_at?->toIso8601String(),
        ];
    }
}

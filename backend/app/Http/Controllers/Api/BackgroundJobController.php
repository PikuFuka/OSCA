<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BackgroundJob;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class BackgroundJobController extends Controller
{
    /**
     * List recent background jobs belonging to the authenticated staff/admin user.
     * GET /api/jobs
     */
    public function index(Request $request)
    {
        $user = $request->user();
        if (!$user instanceof User) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $jobs = BackgroundJob::query()
            ->where('user_id', $user->id)
            ->where('created_at', '>=', now()->subDay())
            ->orderByDesc('created_at')
            ->limit(20)
            ->get()
            ->map(fn (BackgroundJob $job) => $job->toApiArray())
            ->values();

        return response()->json(['data' => $jobs]);
    }

    /**
     * Fetch current status for a single background job owned by the user.
     * GET /api/jobs/{id}
     */
    public function show(Request $request, string $id)
    {
        $job = $this->findAuthorizedJob($request, $id);
        if ($job instanceof \Illuminate\Http\JsonResponse) {
            return $job;
        }

        return response()->json(['data' => $job->toApiArray()]);
    }

    /**
     * Download the artifact produced by a completed background job.
     * GET /api/jobs/{id}/download
     */
    public function download(Request $request, string $id)
    {
        $job = $this->findAuthorizedJob($request, $id);
        if ($job instanceof \Illuminate\Http\JsonResponse) {
            return $job;
        }

        if ($job->status !== BackgroundJob::STATUS_COMPLETED || empty($job->file_path)) {
            return response()->json(['message' => 'File is not ready for download yet.'], 409);
        }

        $disk = Storage::disk('local');
        if (!$disk->exists($job->file_path)) {
            return response()->json(['message' => 'Generated file is no longer available.'], 404);
        }

        $storageRoot = realpath($disk->path(''));
        $fullPath = realpath($disk->path($job->file_path));

        if ($storageRoot === false || $fullPath === false || !str_starts_with($fullPath, $storageRoot . DIRECTORY_SEPARATOR)) {
            return response()->json(['message' => 'Invalid file path.'], 403);
        }

        $downloadName = basename($job->file_name ?: $job->file_path);
        $mimeType = $job->mime_type ?: 'application/octet-stream';

        return response()->download($fullPath, $downloadName, [
            'Content-Type' => $mimeType,
        ]);
    }

    /**
     * Dismiss a job and delete its temporary generated file (if any).
     * DELETE /api/jobs/{id}
     */
    public function destroy(Request $request, string $id)
    {
        $job = $this->findAuthorizedJob($request, $id);
        if ($job instanceof \Illuminate\Http\JsonResponse) {
            return $job;
        }

        if (!empty($job->file_path) && Storage::disk('local')->exists($job->file_path)) {
            Storage::disk('local')->delete($job->file_path);
        }

        $job->delete();

        return response()->json(['deleted' => true]);
    }

    private function findAuthorizedJob(Request $request, string $id): BackgroundJob|\Illuminate\Http\JsonResponse
    {
        $user = $request->user();
        if (!$user instanceof User) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $job = BackgroundJob::find($id);
        if (!$job) {
            return response()->json(['message' => 'Background job not found.'], 404);
        }

        if ((int) $job->user_id !== (int) $user->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if ($job->type === BackgroundJob::TYPE_BACKUP_EXPORT && $user->role !== 'Admin') {
            return response()->json(['message' => 'Unauthorized. Admin access required.'], 403);
        }

        return $job;
    }
}

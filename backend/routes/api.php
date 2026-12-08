<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\SeniorController;
use App\Http\Controllers\Api\RequestController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\BackgroundJobController;
use App\Http\Controllers\Api\BackupController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\OscaIdVacancyController;
use App\Http\Controllers\Api\BirthdayCalendarController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

// Public routes
Route::get('/login', function() {
    return response()->json(['message' => 'Unauthenticated.'], 401);
})->name('login');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/register', [SeniorController::class, 'store']);
// Public endpoint to fetch the next available OSCA ID for registration
Route::get('/seniors/next-id', [SeniorController::class, 'getNextId']);
Route::get('/seniors/barangays', [SeniorController::class, 'barangays']);

// ----------------------------------------------------------------------
// Staff & admin routes (Admin and Staff only).
// NOTE: registered BEFORE the self-service GET /seniors/{id} below so
// static segments (deleted, statistics, ...) are never swallowed by it.
// ----------------------------------------------------------------------
Route::middleware(['auth:sanctum', 'role:Admin,Staff'])->group(function () {
    // Seniors registry management
    Route::get('/seniors', [SeniorController::class, 'index']);
    Route::get('/seniors/deleted', [SeniorController::class, 'deleted']);
    Route::get('/seniors/deceased', [SeniorController::class, 'deceased']);
    Route::post('/seniors/{id}/restore', [SeniorController::class, 'restore']);
    Route::get('/seniors/statistics', [SeniorController::class, 'statistics']);
    Route::get('/seniors/birthdays', [SeniorController::class, 'birthdays']);
    Route::post('/seniors', [SeniorController::class, 'store']);
    Route::put('/seniors/{id}', [SeniorController::class, 'update']);
    Route::delete('/seniors/{id}', [SeniorController::class, 'destroy']);
    Route::post('/seniors/{id}/deceased', [SeniorController::class, 'markDeceased']);
    Route::post('/seniors/{id}/un-deceased', [SeniorController::class, 'unDeceased']);
    Route::post('/seniors/{id}/photo', [SeniorController::class, 'updatePhoto']);
    Route::delete('/seniors/{id}/photo', [SeniorController::class, 'deletePhoto']);
    Route::post('/seniors/{id}/documents', [SeniorController::class, 'uploadDocument']);
    Route::delete('/seniors/{seniorId}/documents/{documentId}', [SeniorController::class, 'deleteDocument']);
    Route::get('/seniors/{id}/history', [SeniorController::class, 'history']);
    Route::post('/seniors/{id}/id-request', [SeniorController::class, 'requestNewId']);

    // Reusable OSCA IDs released by deceased/deleted members
    Route::get('/osca-id-vacancies', [OscaIdVacancyController::class, 'index']);

    // Approval Requests
    Route::get('/requests', [RequestController::class, 'index']);
    Route::put('/requests/{id}/approve', [RequestController::class, 'approve']);
    Route::put('/requests/{id}/reject', [RequestController::class, 'reject']);

    // Activity Logs (reading & logging; clearing stays Admin-only below)
    Route::get('/activity-logs', [ActivityLogController::class, 'index']);
    Route::post('/activity-logs', [ActivityLogController::class, 'store']);

    // Reports
    Route::get('/reports/senior-citizens', [ReportController::class, 'seniorCitizens']);

    // Non-blocking background jobs (exports & backups)
    Route::get('/jobs', [BackgroundJobController::class, 'index']);
    Route::get('/jobs/{id}', [BackgroundJobController::class, 'show']);
    Route::get('/jobs/{id}/download', [BackgroundJobController::class, 'download']);
    Route::delete('/jobs/{id}', [BackgroundJobController::class, 'destroy']);
});

// ----------------------------------------------------------------------
// Admin-only routes (destructive / full-database scope)
// ----------------------------------------------------------------------
Route::middleware(['auth:sanctum', 'role:Admin'])->group(function () {
    // Users (Admin only)
    Route::get('/users', [UserController::class, 'index']);
    Route::post('/users', [UserController::class, 'store']);
    Route::put('/users/{id}', [UserController::class, 'update']);
    Route::delete('/users/{id}', [UserController::class, 'destroy']);

    // Activity Logs
    Route::delete('/activity-logs', [ActivityLogController::class, 'clear']);

    // Backup
    Route::get('/backup/export', [BackupController::class, 'export']);
    Route::post('/backup/import', [BackupController::class, 'import']);

    // Senior Birthday Calendar (Admin only)
    Route::get('/birthdays/month', [BirthdayCalendarController::class, 'month']);
    Route::get('/birthdays/day', [BirthdayCalendarController::class, 'day']);
    Route::get('/birthdays/upcoming', [BirthdayCalendarController::class, 'upcoming']);
    Route::patch('/birthdays/greetings/{seniorId}', [BirthdayCalendarController::class, 'updateGreeting'])->whereNumber('seniorId');
    Route::get('/birthdays/export', [BirthdayCalendarController::class, 'export']);
});

// ----------------------------------------------------------------------
// Self-service routes (any authenticated account, incl. Senior citizens).
// Ownership (own record / own photo / own documents) is enforced inside
// the controllers. Registered LAST so staff statics above take precedence
// over the GET /seniors/{id} wildcard.
// ----------------------------------------------------------------------
Route::middleware('auth:sanctum')->group(function () {
    // Auth
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::patch('/me/theme', [AuthController::class, 'updateThemePreference']);
    Route::post('/change-password', [AuthController::class, 'changePassword']);

    // Senior self-service: own record + own update requests
    Route::get('/seniors/{id}', [SeniorController::class, 'show']);
    Route::post('/requests/update', [RequestController::class, 'storeUpdate']);

    // Media: photos and documents (Senior actors limited to their own)
    Route::get('/storage/profiles/{filename}', [SeniorController::class, 'getProfilePhoto']);
    Route::get('/seniors/{seniorId}/documents/{documentId}', [SeniorController::class, 'getDocument']);
});

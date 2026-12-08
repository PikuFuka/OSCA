<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BirthdayGreeting extends Model
{
    protected $fillable = [
        'senior_id',
        'year',
        'greeted',
        'gift_given',
        'notes',
        'greeted_by',
        'greeted_at',
    ];

    protected $casts = [
        'year' => 'integer',
        'greeted' => 'boolean',
        'gift_given' => 'boolean',
        'greeted_at' => 'datetime',
    ];

    public function senior(): BelongsTo
    {
        return $this->belongsTo(Senior::class);
    }

    public function greetedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'greeted_by');
    }
}

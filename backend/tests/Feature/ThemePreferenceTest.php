<?php

namespace Tests\Feature;

use App\Models\Senior;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ThemePreferenceTest extends TestCase
{
    use RefreshDatabase;

    private function makeStaff(array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'Theme Staff',
            'email' => 'theme-' . uniqid() . '@example.com',
            'password' => 'password123',
            'role' => 'Staff',
        ], $overrides));
    }

    private function makeSenior(array $overrides = []): Senior
    {
        return Senior::create(array_merge([
            'osca_id' => 'OSCA-THM-' . uniqid(),
            'first_name' => 'Theme',
            'last_name' => 'Senior',
            'date_of_birth' => '1958-04-12',
            'age' => 68,
            'sex' => 'Female',
            'barangay' => 'Poblacion I (Barangay I)',
            'street_address' => '100 Main St',
            'status' => 'Active',
            'password' => 'seniorpass',
        ], $overrides));
    }

    public function test_guest_cannot_update_theme_preference(): void
    {
        $this->patchJson('/api/me/theme', ['theme_preference' => 'dark'])
            ->assertStatus(401);
    }

    public function test_staff_can_persist_theme_preference_and_receive_it_on_login_and_me(): void
    {
        $staff = $this->makeStaff();
        $token = $staff->createToken('auth-token')->plainTextToken;

        // Defaults to system
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('theme_preference', 'system');

        // Rejects invalid values
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->patchJson('/api/me/theme', ['theme_preference' => 'sepia'])
            ->assertStatus(422);

        // Persists valid values (light, dark, system, auto)
        foreach (['dark', 'auto', 'light', 'dark'] as $pref) {
            $this->withHeader('Authorization', 'Bearer ' . $token)
                ->patchJson('/api/me/theme', ['theme_preference' => $pref])
                ->assertOk()
                ->assertJsonPath('success', true)
                ->assertJsonPath('theme_preference', $pref);
        }

        $this->assertDatabaseHas('users', [
            'id' => $staff->id,
            'theme_preference' => 'dark',
        ]);

        // Subsequent login returns saved preference
        $this->postJson('/api/login', [
            'email' => $staff->email,
            'password' => 'password123',
        ])
            ->assertOk()
            ->assertJsonPath('user.theme_preference', 'dark');
    }

    public function test_senior_can_persist_theme_preference(): void
    {
        $senior = $this->makeSenior();
        $token = $senior->createToken('senior-token')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->patchJson('/api/me/theme', ['theme_preference' => 'auto'])
            ->assertOk()
            ->assertJsonPath('theme_preference', 'auto');

        $this->assertDatabaseHas('seniors', [
            'id' => $senior->id,
            'theme_preference' => 'auto',
        ]);

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('theme_preference', 'auto');
    }
}

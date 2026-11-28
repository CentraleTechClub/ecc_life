<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class DemoAccountsSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing') || ! config('campus.demo_seed_enabled')) {
            throw new RuntimeException('DemoAccountsSeeder is forbidden outside local/testing with DEMO_SEED_ENABLED=true.');
        }

        $password = (string) config('campus.demo_password');
        if (strlen($password) < 12) {
            throw new RuntimeException('DEMO_PASSWORD must be at least 12 characters.');
        }

        $hash = Hash::make($password);
        $now = now();

        $accounts = [
            ['centraletech@centrale-casablanca.ma', 'Centrale', 'Tech', UserRole::PLATFORM_ADMIN->value, null, null],
            ['bibliobox@centrale-casablanca.ma', 'Responsable', 'BiblioBox', UserRole::BIBLIO_ADMIN->value, null, null],
            ['mehdi.elmouden@centrale-casablanca.ma', 'Mehdi', 'El Mouden', UserRole::BIBLIO_ADMIN->value, null, null],
            ['scolarite@centrale-casablanca.ma', 'Service', 'Scolarité', UserRole::SCOLARITE_STAFF->value, null, null],
            ['campus@centrale-casablanca.ma', 'Campus', 'Manager', UserRole::CAMPUS_STAFF->value, null, null],
            ['jovitejeanpaul.gbatta@centrale-casablanca.ma', 'Jovite Jean-Paul', 'Gbatta', UserRole::MUSIC_APPROVER->value, null, null],
            ['securite@centrale-casablanca.ma', 'Poste', 'Sécurité', UserRole::SECURITY_GUARD->value, null, null],
            ['bde.ecc@centrale-casablanca.ma', 'Bureau des Élèves', 'BDE', UserRole::CLUB_LEAD->value, null, null],
            ['bds.ecc@centrale-casablanca.ma', 'Bureau des Sports', 'BDS', UserRole::CLUB_LEAD->value, null, null],
            ['laundry@centrale-casablanca.ma', 'Responsable', 'Laverie', UserRole::LAUNDRY_ADMIN->value, null, null],
            ['mostafa.rahmouni@centrale-casablanca.ma', 'Mostafa', 'Rahmouni', UserRole::CAMPUS_STAFF->value, null, null],
            ['etudiant@centrale-casablanca.ma', 'Élève', 'Ingénieur', UserRole::STUDENT->value, 'ECC-2026-001', 'B-101'],
            ['student2@centrale-casablanca.ma', 'Deuxième', 'Étudiant', UserRole::STUDENT->value, 'ECC-2026-002', 'B-102'],
            ['student3@centrale-casablanca.ma', 'Troisième', 'Étudiant', UserRole::STUDENT->value, 'ECC-2026-003', 'B-103'],
        ];

        foreach ($accounts as [$email, $firstName, $lastName, $role, $studentId, $roomNumber]) {
            User::updateOrCreate(
                ['email' => strtolower($email)],
                [
                    'password' => $hash,
                    'first_name' => $firstName,
                    'last_name' => $lastName,
                    'role' => $role,
                    'student_id' => $studentId,
                    'room_number' => $roomNumber,
                    'email_verified_at' => $now,
                ]
            );
        }
    }
}

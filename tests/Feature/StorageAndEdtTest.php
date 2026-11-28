<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class StorageAndEdtTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $email, UserRole $role): User
    {
        return User::create([
            'email' => $email,
            'password' => Hash::make('StrongPassword123!'),
            'first_name' => 'Test',
            'last_name' => $role->value,
            'role' => $role,
            'email_verified_at' => now('UTC'),
        ]);
    }

    public function test_announcement_upload_rejects_svg_and_enforces_owner_paths(): void
    {
        Storage::fake('public');

        $club1 = $this->makeUser('bde.ecc@centrale-casablanca.ma', UserRole::CLUB_LEAD);
        $club2 = $this->makeUser('bds.ecc@centrale-casablanca.ma', UserRole::CLUB_LEAD);

        $this->actingAs($club1)->withSession(['auth_version' => 1]);

        // SVG must be rejected (XSS vector)
        $svg = UploadedFile::fake()->createWithContent('flyer.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
        $this->post('/api/storage/announcements', ['file' => $svg], ['Accept' => 'application/json'])
            ->assertStatus(422);

        // Valid 1x1 PNG succeeds without requiring GD
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
        $png = UploadedFile::fake()->createWithContent('poster.png', $pngBytes);
        $upload = $this->post('/api/storage/announcements', ['file' => $png], ['Accept' => 'application/json'])
            ->assertStatus(201);

        $path = $upload->json('path');
        Storage::disk('public')->assertExists($path);

        // Another club cannot attach club1's uploaded file
        $this->actingAs($club2)->withSession(['auth_version' => 1]);
        $this->postJson('/api/clubs/announcements', [
            'title' => 'Spoof',
            'clubName' => 'BDS',
            'description' => 'Desc',
            'attachments' => [['path' => $path, 'url' => $upload->json('url'), 'name' => 'poster.png', 'size' => 100]],
        ])->assertStatus(422);
    }

    public function test_edt_upload_validates_pdf_magic_bytes_and_restores_reference_version(): void
    {
        Storage::fake('public');

        $scolarite = $this->makeUser('scolarite@centrale-casablanca.ma', UserRole::SCOLARITE_STAFF);
        $this->actingAs($scolarite)->withSession(['auth_version' => 1]);

        // Fake PDF without %PDF- header must fail
        $badPdf = UploadedFile::fake()->createWithContent('bad.pdf', 'NOT A REAL PDF');
        $this->post('/api/edt/upload', ['promo' => '1A', 'file' => $badPdf], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $pdf1 = UploadedFile::fake()->createWithContent('edt_v1.pdf', "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
        $r1 = $this->post('/api/edt/upload', ['promo' => '1A', 'file' => $pdf1], ['Accept' => 'application/json'])
            ->assertStatus(201);
        $url1 = $r1->json('edtPdfs.0.pdfDataUrl');

        $pdf2 = UploadedFile::fake()->createWithContent('edt_v2.pdf', "%PDF-1.4\n2 0 obj\n<<>>\nendobj\n%%EOF");
        $r2 = $this->post('/api/edt/upload', ['promo' => '1A', 'file' => $pdf2], ['Accept' => 'application/json'])
            ->assertStatus(201);
        $url2 = $r2->json('edtPdfs.0.pdfDataUrl');
        $this->assertNotSame($url1, $url2);

        // Restore resets active version back to reference version (url1)
        $restored = $this->postJson('/api/edt/reset', ['promo' => '1A'])->assertOk();
        $this->assertSame($url1, $restored->json('edtPdfs.0.pdfDataUrl'));
    }
}

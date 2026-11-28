<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Services\ApiSerializer;
use App\Services\CampusPermissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class AnnouncementController extends Controller
{
    public function index(): JsonResponse
    {
        $nowUtc = now('UTC');
        $announcements = Announcement::query()
            ->where(function ($q) use ($nowUtc) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', $nowUtc);
            })
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Announcement $a) => ApiSerializer::announcement($a))
            ->values();

        return response()->json($announcements);
    }

    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();
        if (! CampusPermissions::canManageAnnouncements($actor)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $data = $request->validate([
            'title' => ['required', 'string', 'max:300'],
            'clubName' => ['required', 'string', 'max:150'],
            'clubEmail' => ['nullable', 'string', 'email', 'max:255'],
            'description' => ['required', 'string', 'max:10000'],
            'eventDate' => ['nullable', 'date'],
            'location' => ['nullable', 'string', 'max:255'],
            'imageUrl' => ['nullable', 'string', 'max:500', 'regex:/^https:\/\/\S+$/i'],
            'registrationLink' => ['nullable', 'string', 'max:500', 'regex:/^https:\/\/\S+$/i'],
            'expiresAt' => ['nullable', 'date'],
            'fontStyle' => ['nullable', 'string', 'max:50'],
            'attachments' => ['nullable', 'array', 'max:10'],
            'position' => ['nullable', 'array'],
        ], [
            'imageUrl.regex' => 'Lien image HTTPS requis.',
            'registrationLink.regex' => 'Lien HTTPS requis.',
            'attachments.max' => 'Pièces jointes limitées à 10 fichiers.',
        ]);

        $attachments = $data['attachments'] ?? [];
        $disk = Storage::disk('public');
        $ownedPrefix = 'campus-files/announcements/'.$actor->id.'/';
        $totalBytes = 0;
        $sanitizedAttachments = [];

        foreach ($attachments as $att) {
            if (! is_array($att)) {
                return response()->json(['message' => 'Pièces jointes invalides.'], 422);
            }

            $raw = (string) ($att['path'] ?? $att['url'] ?? '');
            $cleanPath = ltrim($raw, '/');
            if (str_starts_with($cleanPath, 'storage/')) {
                $cleanPath = substr($cleanPath, 8);
            }

            if (str_contains($cleanPath, '..') || ! str_starts_with($cleanPath, $ownedPrefix) || ! $disk->exists($cleanPath)) {
                return response()->json(['message' => 'Pièce jointe absente ou appartenant à un autre compte.'], 422);
            }

            $rawName = is_string($att['name'] ?? null) ? trim($att['name']) : basename($cleanPath);
            $safeName = preg_replace('/[\x00-\x1F\x7F\/\\\\]+/', '_', $rawName) ?: basename($cleanPath);
            $safeName = mb_substr($safeName, 0, 200);
            $size = $disk->size($cleanPath);
            $totalBytes += $size;
            $mimeType = $disk->mimeType($cleanPath) ?: 'application/octet-stream';

            $sanitizedAttachments[] = [
                'name' => $safeName,
                'path' => $cleanPath,
                'url' => '/storage/'.$cleanPath,
                'size' => $size,
                'mimeType' => $mimeType,
            ];
        }

        if ($totalBytes > 52428800) {
            return response()->json(['message' => 'Pièces jointes limitées à 50 Mo.'], 422);
        }

        $announcement = Announcement::create([
            'title' => trim($data['title']),
            'club_name' => trim($data['clubName']),
            'club_email' => $data['clubEmail'] ?? $actor->email,
            'description' => trim($data['description']),
            'event_date' => isset($data['eventDate']) ? \Carbon\Carbon::parse($data['eventDate'])->utc() : null,
            'location' => $data['location'] ?? null,
            'image_url' => $data['imageUrl'] ?? null,
            'registration_link' => $data['registrationLink'] ?? null,
            'expires_at' => isset($data['expiresAt']) ? \Carbon\Carbon::parse($data['expiresAt'])->utc() : null,
            'font_style' => $data['fontStyle'] ?? 'normal',
            'attachments' => $sanitizedAttachments,
            'position' => $data['position'] ?? ['x' => 50, 'y' => 50, 'width' => 'medium', 'rotation' => 0],
            'created_by_id' => $actor->id,
        ]);

        return response()->json([
            'message' => 'Affiche publiée sur le tableau de bord associatif !',
            'announcement' => ApiSerializer::announcement($announcement),
        ], 201);
    }

    public function autoArrange(Request $request): JsonResponse
    {
        $actor = $request->user();
        if (! CampusPermissions::canManageAnnouncements($actor)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $query = Announcement::query()->orderBy('id');
        if ($actor->role !== UserRole::PLATFORM_ADMIN) {
            $query->where('created_by_id', $actor->id);
        }

        $owned = $query->get();
        foreach ($owned as $idx => $ann) {
            $ann->forceFill([
                'position' => [
                    'x' => 30 + ($idx % 3) * 320,
                    'y' => 20 + intdiv($idx, 3) * 220,
                    'width' => 'medium',
                    'rotation' => $idx % 2 === 0 ? 1 : -1,
                ],
            ])->save();
        }

        return response()->json(['message' => 'Tableau réorganisé en grille ordonnée.']);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $announcement = Announcement::find($id);

        if (! $announcement || ($announcement->created_by_id !== $actor->id && $actor->role !== UserRole::PLATFORM_ADMIN)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $announcement->delete();

        return response()->json(['message' => 'Affiche retirée du tableau.']);
    }
}

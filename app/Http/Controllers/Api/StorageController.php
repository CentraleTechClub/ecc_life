<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Services\CampusPermissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class StorageController extends Controller
{
    public function uploadAnnouncementFile(Request $request): JsonResponse
    {
        $actor = $request->user();
        if (! CampusPermissions::canManageAnnouncements($actor)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $request->validate([
            'file' => [
                'required',
                'file',
                'max:20480',
                'mimes:pdf,png,jpg,jpeg,webp',
                'mimetypes:application/pdf,image/png,image/jpeg,image/webp',
            ],
        ], [
            'file.max' => 'Chaque fichier est limité à 20 Mo.',
            'file.mimes' => 'Formats autorisés : PDF, PNG, JPG, WEBP uniquement.',
            'file.mimetypes' => 'Type de fichier non autorisé.',
        ]);

        $file = $request->file('file');
        $ext = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension());
        if (! in_array($ext, ['pdf', 'png', 'jpg', 'jpeg', 'webp'], true)) {
            return response()->json(['message' => 'Extension de fichier non autorisée.'], 422);
        }

        if ($ext === 'pdf') {
            $head = file_get_contents($file->getRealPath(), false, null, 0, 5);
            if ($head !== '%PDF-') {
                return response()->json(['message' => 'Fichier PDF invalide.'], 422);
            }
        }

        $directory = 'campus-files/announcements/'.$actor->id;
        $filename = Str::uuid()->toString().'.'.$ext;
        $disk = Storage::disk('public');
        $storedPath = $disk->putFileAs($directory, $file, $filename);

        if ($storedPath === false) {
            return response()->json(['message' => 'Échec de l’enregistrement du fichier.'], 500);
        }

        return response()->json([
            'url' => '/storage/'.$storedPath,
            'path' => $storedPath,
            'size' => $file->getSize(),
            'error' => null,
        ], 201);
    }

    public function deleteAnnouncementFiles(Request $request): JsonResponse
    {
        $actor = $request->user();
        if (! CampusPermissions::canManageAnnouncements($actor)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $data = $request->validate([
            'paths' => ['required', 'array', 'min:1', 'max:20'],
            'paths.*' => ['required', 'string', 'max:300'],
        ]);

        $disk = Storage::disk('public');
        $ownedPrefix = 'campus-files/announcements/'.$actor->id.'/';

        foreach ($data['paths'] as $rawPath) {
            $cleanPath = ltrim($rawPath, '/');
            $cleanPath = str_starts_with($cleanPath, 'storage/') ? substr($cleanPath, 8) : $cleanPath;

            if (str_contains($cleanPath, '..') || ! str_starts_with($cleanPath, 'campus-files/announcements/')) {
                return response()->json(['message' => 'Chemin de fichier invalide.'], 422);
            }

            if ($actor->role !== UserRole::PLATFORM_ADMIN && ! str_starts_with($cleanPath, $ownedPrefix)) {
                return response()->json(['message' => 'Suppression non autorisée.'], 403);
            }

            if ($disk->exists($cleanPath)) {
                $disk->delete($cleanPath);
            }
        }

        return response()->json(['success' => true]);
    }
}

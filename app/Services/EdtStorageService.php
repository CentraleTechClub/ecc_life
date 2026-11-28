<?php

namespace App\Services;

use App\Models\CampusEdt;
use App\Models\CampusEdtVersion;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

class EdtStorageService
{
    public const VALID_PROMOS = ['1A', '2A', '3A', 'B1', 'B2', 'B3', 'B4'];

    /**
     * @return array<int, array<string, mixed>>
     */
    public function currentList(): array
    {
        return CampusEdt::query()
            ->with('activeVersion')
            ->get()
            ->map(fn (CampusEdt $edt) => $edt->activeVersion ? ApiSerializer::edtVersion($edt->activeVersion) : null)
            ->filter()
            ->values()
            ->all();
    }

    /**
     * @return array{message: string, edtPdfs: array<int, array<string, mixed>>}
     */
    public function publish(User $actor, string $promo, UploadedFile $file): array
    {
        if (! CampusPermissions::canManageEdt($actor)) {
            throw new HttpException(403, 'Accès refusé.');
        }

        if (! in_array($promo, self::VALID_PROMOS, true)) {
            throw new HttpException(422, 'Promotion invalide.');
        }

        $head = file_get_contents($file->getRealPath(), false, null, 0, 5);
        if ($head !== '%PDF-') {
            throw new HttpException(422, 'Le fichier doit être un PDF valide (%PDF-).');
        }

        $directory = 'edt_documents/edt/'.$promo;
        $filename = Str::uuid()->toString().'.pdf';
        $disk = Storage::disk('public');
        $diskPath = $disk->putFileAs($directory, $file, $filename);

        if ($diskPath === false) {
            throw new HttpException(500, 'Échec de l’enregistrement du PDF.');
        }

        $fileSize = (int) $file->getSize();
        $originalName = mb_substr($file->getClientOriginalName() ?: "EDT_{$promo}.pdf", 0, 200);

        Cache::store('database')->lock('campus:booking-engine', 10)->block(5, function () use ($actor, $promo, $diskPath, $originalName, $fileSize) {
            DB::transaction(function () use ($actor, $promo, $diskPath, $originalName, $fileSize) {
                $nowUtc = now('UTC');
                $version = CampusEdtVersion::create([
                    'promo' => $promo,
                    'disk_path' => $diskPath,
                    'file_name' => $originalName,
                    'file_size' => $fileSize,
                    'week_monday' => CampusTime::currentEdtWeekMonday($nowUtc),
                    'uploaded_by' => $actor->email,
                    'uploaded_at' => $nowUtc,
                ]);

                $existing = CampusEdt::lockForUpdate()->find($promo);
                if ($existing) {
                    $existing->forceFill(['active_version_id' => $version->id])->save();
                } else {
                    CampusEdt::create([
                        'promo' => $promo,
                        'active_version_id' => $version->id,
                        'reference_version_id' => $version->id,
                    ]);
                }
            }, 3);
        });

        return [
            'message' => 'Emploi du temps enregistré.',
            'edtPdfs' => $this->currentList(),
        ];
    }

    /**
     * @return array{message: string, edtPdfs: array<int, array<string, mixed>>}
     */
    public function restore(User $actor, string $promo): array
    {
        if (! CampusPermissions::canManageEdt($actor)) {
            throw new HttpException(403, 'Accès refusé.');
        }

        if (! in_array($promo, self::VALID_PROMOS, true)) {
            throw new HttpException(422, 'Promotion invalide.');
        }

        Cache::store('database')->lock('campus:booking-engine', 10)->block(5, function () use ($promo) {
            DB::transaction(function () use ($promo) {
                $edt = CampusEdt::lockForUpdate()->find($promo);
                if (! $edt) {
                    throw new HttpException(404, 'Aucun document de référence enregistré.');
                }

                $edt->forceFill(['active_version_id' => $edt->reference_version_id])->save();
            }, 3);
        });

        return [
            'message' => 'Emploi du temps de référence restauré.',
            'edtPdfs' => $this->currentList(),
        ];
    }
}

<?php

namespace App\Console\Commands;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\ReservationParticipant;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class ExpireStaleInvitations extends Command
{
    protected $signature = 'campus:expire-invitations';

    protected $description = 'Cancel PENDING_MEMBERS reservations whose expired invitations prevent reaching required confirmations';

    public function handle(): int
    {
        $cancelledCount = Cache::store('database')
            ->lock('campus:booking-engine', 10)
            ->block(5, function () {
                return DB::transaction(function () {
                    $nowUtc = now('UTC');
                    $cancelled = 0;

                    ReservationParticipant::query()
                        ->where('status', 'PENDING')
                        ->where('expires_at', '<=', $nowUtc)
                        ->update([
                            'status' => 'DECLINED',
                            'confirmation_token_hash' => null,
                        ]);

                    $pendingReservations = Reservation::query()
                        ->where('status', ReservationStatus::PENDING_MEMBERS->value)
                        ->with('participants')
                        ->lockForUpdate()
                        ->get();

                    foreach ($pendingReservations as $res) {
                        $eligibleCount = $res->participants
                            ->where('status', '!=', 'DECLINED')
                            ->count();

                        if ($eligibleCount < ($res->required_confirmations ?? 1)) {
                            $res->forceFill([
                                'status' => ReservationStatus::CANCELLED,
                                'updated_at' => $nowUtc,
                            ])->save();
                            $cancelled++;
                        }
                    }

                    return $cancelled;
                }, 3);
            });

        $this->line("Expired stale invitations processed (cancelled={$cancelledCount}).");

        return self::SUCCESS;
    }
}

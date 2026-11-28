<?php

namespace App\Http\Controllers\Api;

use App\Enums\QuotaType;
use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\BlockedSlot;
use App\Models\CampusEdt;
use App\Models\QuotaReset;
use App\Models\Reservation;
use App\Models\Resource;
use App\Models\ResourceCategory;
use App\Models\User;
use App\Rules\SafePassword;
use App\Services\ApiSerializer;
use App\Services\CampusPermissions;
use App\Services\CampusSettingsService;
use App\Services\CampusTime;
use App\Services\QuotaCalculatorService;
use App\Support\AccountInput;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class AdminController extends Controller
{
    public function publicSettings(CampusSettingsService $settings): JsonResponse
    {
        return response()->json($settings->publicPayload());
    }

    public function overview(CampusSettingsService $settings): JsonResponse
    {
        $nowUtc = now('UTC');
        $todayStr = now(CampusTime::tz())->format('Y-m-d');
        [$todayStartUtc, $todayEndUtc] = CampusTime::dayBoundsUtc($todayStr, false);
        [$weekStartUtc, $weekEndUtc] = CampusTime::mondayBoundsUtc($nowUtc);
        $thirtyDaysAgoUtc = $nowUtc->copy()->subDays(30);

        $inactiveStatuses = [
            ReservationStatus::CANCELLED->value,
            ReservationStatus::REJECTED->value,
            ReservationStatus::DRAFT->value,
        ];

        $roleCounts = User::query()
            ->select('role', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('role')
            ->pluck('aggregate', 'role')
            ->all();

        $byRole = [];
        foreach (UserRole::values() as $r) {
            $byRole[$r] = (int) ($roleCounts[$r] ?? 0);
        }

        $totalUsers = array_sum($byRole);
        $verifiedUsers = User::whereNotNull('email_verified_at')->count();

        $todayReservations = Reservation::query()
            ->whereNotIn('status', $inactiveStatuses)
            ->where('start_time', '<', $todayEndUtc)
            ->where('end_time', '>', $todayStartUtc)
            ->count();

        $weekReservations = Reservation::query()
            ->whereNotIn('status', $inactiveStatuses)
            ->where('start_time', '>=', $weekStartUtc)
            ->where('start_time', '<', $weekEndUtc)
            ->count();

        $last30DaysReservations = Reservation::query()
            ->whereNotIn('status', $inactiveStatuses)
            ->where('start_time', '>=', $thirtyDaysAgoUtc)
            ->count();

        $pendingApprovals = Reservation::query()
            ->whereIn('status', [
                ReservationStatus::PENDING_SCOLARITE->value,
                ReservationStatus::PENDING_CAMPUS->value,
            ])
            ->where('end_time', '>', $nowUtc)
            ->count();

        $typeCountsRaw = DB::table('reservations')
            ->join('resources', 'reservations.resource_id', '=', 'resources.id')
            ->whereNotIn('reservations.status', $inactiveStatuses)
            ->where('reservations.start_time', '>=', $thirtyDaysAgoUtc)
            ->select('resources.type', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('resources.type')
            ->pluck('aggregate', 'type')
            ->all();

        $byType = [];
        foreach (ResourceType::values() as $t) {
            $byType[$t] = (int) ($typeCountsRaw[$t] ?? 0);
        }

        $statusCountsRaw = Reservation::query()
            ->where('created_at', '>=', $thirtyDaysAgoUtc)
            ->select('status', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('status')
            ->pluck('aggregate', 'status')
            ->all();

        $byStatus = [];
        foreach (ReservationStatus::values() as $st) {
            $byStatus[$st] = (int) ($statusCountsRaw[$st] ?? 0);
        }

        $topResources = DB::table('reservations')
            ->join('resources', 'reservations.resource_id', '=', 'resources.id')
            ->whereNotIn('reservations.status', $inactiveStatuses)
            ->where('reservations.start_time', '>=', $thirtyDaysAgoUtc)
            ->select(
                'resources.id',
                'resources.name',
                'resources.code',
                'resources.type',
                DB::raw('COUNT(*) as bookings_count')
            )
            ->groupBy('resources.id', 'resources.name', 'resources.code', 'resources.type')
            ->orderByDesc('bookings_count')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'name' => (string) $row->name,
                'code' => (string) $row->code,
                'type' => (string) $row->type,
                'count' => (int) $row->bookings_count,
            ])
            ->values()
            ->all();

        $recentReservations = Reservation::query()
            ->with(['resource', 'user'])
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(fn (Reservation $r) => [
                'id' => $r->id,
                'resourceName' => $r->resource?->name ?? 'Espace #'.$r->resource_id,
                'resourceCode' => $r->resource?->code ?? '',
                'resourceType' => $r->resource?->type->value ?? 'ROOM',
                'requesterName' => $r->user?->fullName() ?? 'Utilisateur',
                'requesterEmail' => $r->user?->email ?? '',
                'status' => $r->status->value,
                'startTime' => CampusTime::toIsoZ($r->start_time),
                'endTime' => CampusTime::toIsoZ($r->end_time),
                'createdAt' => CampusTime::toIsoZ($r->created_at),
            ])
            ->values()
            ->all();

        return response()->json([
            'users' => [
                'total' => $totalUsers,
                'verified' => $verifiedUsers,
                'unverified' => max(0, $totalUsers - $verifiedUsers),
                'byRole' => $byRole,
            ],
            'reservations' => [
                'today' => $todayReservations,
                'thisWeek' => $weekReservations,
                'last30Days' => $last30DaysReservations,
                'pendingApprovals' => $pendingApprovals,
                'byType' => $byType,
                'byStatus' => $byStatus,
                'topResources' => $topResources,
                'recent' => $recentReservations,
            ],
            'content' => [
                'activeAnnouncements' => Announcement::query()
                    ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', $nowUtc))
                    ->count(),
                'publishedEdts' => CampusEdt::count(),
                'totalResources' => Resource::count(),
                'maintenanceResources' => Resource::where('status', '!=', 'AVAILABLE')->count(),
                'activeBlockedSlots' => BlockedSlot::where('end_time', '>', $nowUtc)->count(),
            ],
            'system' => [
                'dbDriver' => (string) config('database.default'),
                'emailDeliveryMode' => (string) config('campus.email_delivery_mode', 'redirect'),
                'pendingJobs' => DB::table('jobs')->count(),
                'failedJobs' => DB::table('failed_jobs')->count(),
                'timezone' => CampusTime::tz(),
                'biblioWeeklyLimit' => $settings->int('biblio_weekly_limit_sessions', 5),
                'laundryWeeklyLimit' => $settings->int('laundry_weekly_limit_hours', 8),
            ],
        ]);
    }

    public function quotas(Request $request, QuotaCalculatorService $quotas, CampusSettingsService $settings): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $nowUtc = now('UTC');

        $query = User::query()
            ->where('role', UserRole::STUDENT->value)
            ->whereNotNull('email_verified_at')
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->orderBy('id');

        if ($search !== '') {
            $like = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(email) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(first_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(last_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(student_id, \'\')) LIKE ?', [$like]);
            });
        }

        $biblioLimit = $settings->float('biblio_weekly_limit_sessions', 5);
        $laundryLimit = $settings->float('laundry_weekly_limit_hours', 8);

        $students = $query->limit(250)->get()->map(function (User $student) use ($quotas, $nowUtc, $biblioLimit, $laundryLimit) {
            $biblioUsed = $quotas->usedHours($student->id, ResourceType::BOX, $nowUtc);
            $laundryUsed = $quotas->usedHours($student->id, ResourceType::LAUNDRY, $nowUtc);

            return [
                'id' => $student->id,
                'firstName' => $student->first_name,
                'lastName' => $student->last_name,
                'email' => $student->email,
                'studentId' => $student->student_id,
                'roomNumber' => $student->room_number,
                'biblioUsed' => $biblioUsed,
                'biblioLimit' => $biblioLimit,
                'biblioRemaining' => max(0.0, $biblioLimit - $biblioUsed),
                'laundryUsed' => $laundryUsed,
                'laundryLimit' => $laundryLimit,
                'laundryRemaining' => max(0.0, $laundryLimit - $laundryUsed),
            ];
        })->values();

        $recentResets = QuotaReset::query()
            ->with('user')
            ->orderByDesc('reset_at')
            ->limit(25)
            ->get()
            ->map(function (QuotaReset $qr) {
                $admin = $qr->reset_by_id ? User::find($qr->reset_by_id) : null;

                return [
                    'id' => $qr->id,
                    'studentName' => $qr->user?->fullName() ?? 'Étudiant #'.$qr->user_id,
                    'studentEmail' => $qr->user?->email ?? '',
                    'quotaType' => $qr->quota_type->value,
                    'weekNumber' => $qr->week_number,
                    'year' => $qr->year,
                    'resetBy' => $admin?->fullName() ?? 'Superadmin',
                    'resetAt' => CampusTime::toIsoZ($qr->reset_at),
                ];
            })
            ->values();

        return response()->json([
            'limits' => [
                'biblioSessions' => $biblioLimit,
                'laundryHours' => $laundryLimit,
            ],
            'students' => $students,
            'recentResets' => $recentResets,
        ]);
    }

    public function resetAllQuotas(Request $request): JsonResponse
    {
        $data = $request->validate([
            'quotaType' => ['required', 'string', Rule::in(QuotaType::values())],
        ]);

        $actor = $request->user();
        $quotaType = $data['quotaType'];

        $count = Cache::store('database')
            ->lock('campus:booking-engine', 10)
            ->block(5, function () use ($actor, $quotaType) {
                return DB::transaction(function () use ($actor, $quotaType) {
                    $nowUtc = now('UTC');
                    [, , $isoWeek, $isoYear] = CampusTime::mondayBoundsUtc($nowUtc);

                    $studentIds = User::query()
                        ->where('role', UserRole::STUDENT->value)
                        ->whereNotNull('email_verified_at')
                        ->pluck('id');

                    $rows = [];
                    foreach ($studentIds as $sid) {
                        $rows[] = [
                            'user_id' => $sid,
                            'quota_type' => $quotaType,
                            'week_number' => $isoWeek,
                            'year' => $isoYear,
                            'reset_at' => $nowUtc,
                            'reset_by_id' => $actor->id,
                        ];
                    }

                    if ($rows !== []) {
                        foreach (array_chunk($rows, 200) as $chunk) {
                            DB::table('quota_resets')->insert($chunk);
                        }
                    }

                    return count($rows);
                }, 3);
            });

        $label = $quotaType === QuotaType::BIBLIO_SESSIONS->value ? 'BiblioBox' : 'Laverie';

        return response()->json([
            'message' => "Quotas {$label} réinitialisés pour {$count} étudiant(s).",
            'count' => $count,
        ]);
    }

    public function settings(CampusSettingsService $settings): JsonResponse
    {
        return response()->json([
            'settings' => $settings->all(),
            'defaults' => CampusSettingsService::defaults(),
        ]);
    }

    public function updateSettings(Request $request, CampusSettingsService $settings): JsonResponse
    {
        $validated = $request->validate([
            'biblio_weekly_limit_sessions' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'biblio_max_session_hours' => ['sometimes', 'integer', 'min:1', 'max:12'],
            'biblio_min_co_participants' => ['sometimes', 'integer', 'min:0', 'max:10'],
            'laundry_weekly_limit_hours' => ['sometimes', 'integer', 'min:1', 'max:40'],
            'laundry_max_session_hours' => ['sometimes', 'integer', 'min:1', 'max:8'],
            'sport_private_min_co_participants' => ['sometimes', 'integer', 'min:0', 'max:20'],
            'room_scolarite_start' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'room_scolarite_end' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'music_open_hour' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'music_close_hour' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'music_min_advance_hours' => ['sometimes', 'integer', 'min:0', 'max:72'],
            'music_daily_limit_per_user' => ['sometimes', 'integer', 'min:1', 'max:10'],
            'music_manager_name' => ['sometimes', 'string', 'min:1', 'max:120'],
            'music_whatsapp_phone' => ['sometimes', 'nullable', 'string', 'max:40', 'regex:/^[+]?[0-9 () .-]{0,40}$/'],
            'music_default_pickup_note' => ['sometimes', 'nullable', 'string', 'max:500'],
            'sports_priority_emails' => ['sometimes', 'array', 'max:20'],
            'sports_priority_emails.*' => ['required', 'string', 'email', 'max:255', 'regex:/^[^@\s]+@(centrale-casablanca|centralecasablanca)\.ma$/i'],
            'support_email' => ['sometimes', 'string', 'email', 'max:255'],
            'edunao_url' => ['sometimes', 'string', 'max:500', 'regex:/^https:\/\/\S+$/i'],
            'proes_url' => ['sometimes', 'string', 'max:500', 'regex:/^https:\/\/\S+$/i'],
            'campus_banner_enabled' => ['sometimes', 'boolean'],
            'campus_banner_message' => ['sometimes', 'nullable', 'string', 'max:500'],
            'shuttle_student_rows' => ['sometimes', 'array', 'max:40'],
            'shuttle_student_rows.*.days' => ['required_with:shuttle_student_rows', 'string', 'max:60'],
            'shuttle_student_rows.*.service' => ['required_with:shuttle_student_rows', 'string', 'max:80'],
            'shuttle_student_rows.*.seats' => ['required_with:shuttle_student_rows', 'integer', 'min:1', 'max:200'],
            'shuttle_student_rows.*.departure' => ['required_with:shuttle_student_rows', 'string', 'max:100'],
            'shuttle_student_rows.*.arrival' => ['required_with:shuttle_student_rows', 'string', 'max:100'],
            'shuttle_student_rows.*.depTime' => ['required_with:shuttle_student_rows', 'string', 'max:20'],
            'shuttle_student_rows.*.arrTime' => ['required_with:shuttle_student_rows', 'string', 'max:20'],
            'shuttle_stagiaires_rows' => ['sometimes', 'array', 'max:20'],
            'shuttle_stagiaires_rows.*.days' => ['required_with:shuttle_stagiaires_rows', 'string', 'max:60'],
            'shuttle_stagiaires_rows.*.service' => ['required_with:shuttle_stagiaires_rows', 'string', 'max:80'],
            'shuttle_stagiaires_rows.*.seats' => ['required_with:shuttle_stagiaires_rows', 'integer', 'min:1', 'max:200'],
            'shuttle_stagiaires_rows.*.departure' => ['required_with:shuttle_stagiaires_rows', 'string', 'max:100'],
            'shuttle_stagiaires_rows.*.stops' => ['required_with:shuttle_stagiaires_rows', 'array', 'min:1', 'max:15'],
            'shuttle_stagiaires_rows.*.stops.*' => ['required', 'string', 'max:100'],
            'shuttle_stagiaires_rows.*.time' => ['required_with:shuttle_stagiaires_rows', 'string', 'max:20'],
        ]);

        if (array_key_exists('music_whatsapp_phone', $validated)) {
            $validated['music_whatsapp_phone'] = trim((string) ($validated['music_whatsapp_phone'] ?? ''));
        }
        if (array_key_exists('music_default_pickup_note', $validated)) {
            $validated['music_default_pickup_note'] = trim((string) ($validated['music_default_pickup_note'] ?? ''));
        }
        if (array_key_exists('campus_banner_message', $validated)) {
            $validated['campus_banner_message'] = trim((string) ($validated['campus_banner_message'] ?? ''));
        }
        if (array_key_exists('sports_priority_emails', $validated)) {
            $validated['sports_priority_emails'] = array_values(array_unique(array_map(
                fn (string $e) => AccountInput::email($e),
                $validated['sports_priority_emails']
            )));
        }

        $updated = $settings->update($request->user(), $validated);

        return response()->json([
            'message' => 'Paramètres de la plateforme enregistrés.',
            'settings' => $updated,
        ]);
    }

    public function resources(): JsonResponse
    {
        $categories = ResourceCategory::query()->orderBy('id')->get()->map(fn (ResourceCategory $c) => [
            'id' => $c->id,
            'code' => $c->code,
            'name' => $c->name,
            'type' => $c->type->value,
        ])->values();

        $resources = Resource::query()->orderBy('id')->get()->map(fn (Resource $r) => ApiSerializer::resource($r))->values();

        return response()->json([
            'categories' => $categories,
            'resources' => $resources,
        ]);
    }

    public function storeResource(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'code' => ['required', 'string', 'max:50', 'unique:resources,code'],
            'type' => ['required', 'string', Rule::in(ResourceType::values())],
            'capacity' => ['required', 'integer', 'min:1', 'max:1000'],
            'location' => ['nullable', 'string', 'max:200'],
            'equipment' => ['nullable', 'string', 'max:2000'],
            'status' => ['sometimes', 'string', Rule::in(['AVAILABLE', 'MAINTENANCE', 'BLOCKED'])],
            'categoryId' => ['nullable', 'integer', 'exists:resource_categories,id'],
        ]);

        $categoryId = $data['categoryId'] ?? ResourceCategory::where('type', $data['type'])->value('id');
        if (! $categoryId) {
            return response()->json(['message' => 'Catégorie introuvable pour ce type de ressource.'], 422);
        }

        $resource = Resource::create([
            'name' => trim($data['name']),
            'code' => strtoupper(trim($data['code'])),
            'type' => $data['type'],
            'capacity' => (int) $data['capacity'],
            'location' => isset($data['location']) ? trim($data['location']) : null,
            'equipment' => isset($data['equipment']) ? trim($data['equipment']) : null,
            'status' => $data['status'] ?? 'AVAILABLE',
            'category_id' => (int) $categoryId,
        ]);

        return response()->json([
            'message' => 'Ressource ajoutée au catalogue.',
            'resource' => ApiSerializer::resource($resource),
        ], 201);
    }

    public function updateResource(Request $request, int $id): JsonResponse
    {
        $resource = Resource::find($id);
        if (! $resource) {
            return response()->json(['message' => 'Ressource introuvable.'], 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'code' => ['sometimes', 'string', 'max:50', Rule::unique('resources', 'code')->ignore($resource->id)],
            'capacity' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'location' => ['sometimes', 'nullable', 'string', 'max:200'],
            'equipment' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'status' => ['sometimes', 'string', Rule::in(['AVAILABLE', 'MAINTENANCE', 'BLOCKED'])],
        ]);

        $updates = [];
        if (array_key_exists('name', $data)) {
            $updates['name'] = trim($data['name']);
        }
        if (array_key_exists('code', $data)) {
            $updates['code'] = strtoupper(trim($data['code']));
        }
        if (array_key_exists('capacity', $data)) {
            $updates['capacity'] = (int) $data['capacity'];
        }
        if (array_key_exists('location', $data)) {
            $updates['location'] = $data['location'] !== null ? trim($data['location']) : null;
        }
        if (array_key_exists('equipment', $data)) {
            $updates['equipment'] = $data['equipment'] !== null ? trim($data['equipment']) : null;
        }
        if (array_key_exists('status', $data)) {
            $updates['status'] = $data['status'];
        }

        $resource->forceFill($updates)->save();

        return response()->json([
            'message' => 'Ressource mise à jour.',
            'resource' => ApiSerializer::resource($resource->fresh()),
        ]);
    }

    public function destroyResource(int $id): JsonResponse
    {
        $resource = Resource::find($id);
        if (! $resource) {
            return response()->json(['message' => 'Ressource introuvable.'], 404);
        }

        $resource->delete();

        return response()->json(['message' => 'Ressource supprimée du catalogue.']);
    }

    public function blockedSlots(): JsonResponse
    {
        $slots = BlockedSlot::query()
            ->with('resource')
            ->orderByDesc('start_time')
            ->limit(200)
            ->get()
            ->map(function (BlockedSlot $b) {
                $creator = $b->created_by_id ? User::find($b->created_by_id) : null;

                return [
                    ...ApiSerializer::blockedSlot($b),
                    'resourceName' => $b->resource?->name ?? 'Ressource #'.$b->resource_id,
                    'resourceCode' => $b->resource?->code ?? '',
                    'resourceType' => $b->resource?->type->value ?? 'ROOM',
                    'createdByName' => $creator?->fullName() ?? 'Administration',
                ];
            })
            ->values();

        return response()->json($slots);
    }

    public function storeBlockedSlot(Request $request): JsonResponse
    {
        $data = $request->validate([
            'resourceId' => ['required', 'integer', 'exists:resources,id'],
            'title' => ['required', 'string', 'max:255'],
            'date' => ['nullable', 'string', 'regex:/^\d{4}-\d{2}-\d{2}$/'],
            'startTime' => ['required', 'string'],
            'endTime' => ['required', 'string'],
        ]);

        $date = (string) ($data['date'] ?? '');
        $rawStart = (string) $data['startTime'];
        $rawEnd = (string) $data['endTime'];

        if ($date !== '' && ! str_contains($rawStart, 'T')) {
            $startUtc = CampusTime::campusDateTimeToUtc($date, $rawStart);
        } else {
            $startUtc = CampusTime::parseIsoToUtc($rawStart);
        }

        if ($date !== '' && ! str_contains($rawEnd, 'T')) {
            $endDate = ($rawEnd === '00:00' || $rawEnd <= $rawStart)
                ? Carbon::createFromFormat('Y-m-d', $date, CampusTime::tz())->addDay()->format('Y-m-d')
                : $date;
            $endUtc = CampusTime::campusDateTimeToUtc($endDate, $rawEnd);
        } else {
            $endUtc = CampusTime::parseIsoToUtc($rawEnd);
        }

        if ($endUtc->lte($startUtc)) {
            return response()->json(['message' => 'L’heure de fin doit être postérieure à l’heure de début.'], 422);
        }

        $slot = BlockedSlot::create([
            'resource_id' => (int) $data['resourceId'],
            'title' => trim($data['title']),
            'start_time' => $startUtc,
            'end_time' => $endUtc,
            'created_by_id' => $request->user()->id,
            'created_at' => now('UTC'),
        ]);

        $slot->load('resource');

        return response()->json([
            'message' => 'Créneau bloqué enregistré.',
            'blockedSlot' => [
                ...ApiSerializer::blockedSlot($slot),
                'resourceName' => $slot->resource?->name ?? '',
                'resourceCode' => $slot->resource?->code ?? '',
                'resourceType' => $slot->resource?->type->value ?? 'ROOM',
            ],
        ], 201);
    }

    public function destroyBlockedSlot(int $id): JsonResponse
    {
        $slot = BlockedSlot::find($id);
        if (! $slot) {
            return response()->json(['message' => 'Créneau bloqué introuvable.'], 404);
        }

        $slot->delete();

        return response()->json(['message' => 'Créneau débloqué.']);
    }

    public function users(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $role = trim((string) $request->query('role', ''));

        $query = User::query()->orderByRaw("CASE WHEN role = 'PLATFORM_ADMIN' THEN 0 WHEN role != 'STUDENT' THEN 1 ELSE 2 END")
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->orderBy('id');

        if ($role !== '' && in_array($role, UserRole::values(), true)) {
            $query->where('role', $role);
        }

        if ($search !== '') {
            $like = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(email) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(first_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(last_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(student_id, \'\')) LIKE ?', [$like]);
            });
        }

        $items = $query->limit(300)->get()->map(fn (User $u) => [
            ...ApiSerializer::user($u),
            'isProtectedSuperAdmin' => CampusPermissions::isProtectedSuperAdmin($u),
        ])->values();

        return response()->json([
            'protectedSuperAdminEmail' => CampusPermissions::PROTECTED_SUPERADMIN_EMAIL,
            'users' => $items,
        ]);
    }

    public function storeUser(Request $request): JsonResponse
    {
        AccountInput::normalizeEmail($request);

        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255', 'regex:/^[^@\s]+@centrale-casablanca\.ma$/i', 'unique:users,email'],
            'firstName' => ['required', 'string', 'min:1', 'max:100'],
            'lastName' => ['required', 'string', 'min:1', 'max:100'],
            'role' => ['required', 'string', Rule::in(UserRole::values())],
            'password' => ['required', 'string', Password::min(12), new SafePassword],
            'studentId' => ['nullable', 'string', 'max:64', 'unique:users,student_id'],
            'roomNumber' => ['nullable', 'string', 'max:64'],
            'currentPassword' => ['required', 'string', new SafePassword],
        ], [
            'email.regex' => 'Une adresse institutionnelle @centrale-casablanca.ma est requise.',
        ]);

        $actor = $request->user();
        if (! Hash::check($data['currentPassword'], $actor->password)) {
            return response()->json(['message' => 'Votre mot de passe administrateur est incorrect.'], 403);
        }

        $email = AccountInput::email($data['email']);
        if (CampusPermissions::isProtectedSuperAdmin($email) && $data['role'] !== UserRole::PLATFORM_ADMIN->value) {
            return response()->json([
                'message' => 'Le compte principal CentraleTech doit obligatoirement avoir le rôle PLATFORM_ADMIN.',
            ], 422);
        }

        $created = User::create([
            'email' => $email,
            'password' => Hash::make($data['password']),
            'first_name' => trim($data['firstName']),
            'last_name' => trim($data['lastName']),
            'role' => $data['role'],
            'student_id' => isset($data['studentId']) && trim($data['studentId']) !== '' ? trim($data['studentId']) : null,
            'room_number' => isset($data['roomNumber']) && trim($data['roomNumber']) !== '' ? trim($data['roomNumber']) : null,
            'email_verified_at' => now('UTC'),
        ]);

        return response()->json([
            'message' => "Compte vérifié créé pour {$created->email}.",
            'user' => [
                ...ApiSerializer::user($created),
                'isProtectedSuperAdmin' => CampusPermissions::isProtectedSuperAdmin($created),
            ],
        ], 201);
    }

    public function updateUserRole(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'role' => ['required', 'string', Rule::in(UserRole::values())],
            'currentPassword' => ['required', 'string', new SafePassword],
        ]);

        $actor = $request->user();
        if (! Hash::check($data['currentPassword'], $actor->password)) {
            return response()->json(['message' => 'Votre mot de passe administrateur est incorrect.'], 403);
        }

        $newRole = UserRole::from($data['role']);

        $result = DB::transaction(function () use ($id, $actor, $newRole, $request) {
            $target = User::where('id', $id)->lockForUpdate()->first();
            if (! $target) {
                return ['status' => 404, 'payload' => ['message' => 'Utilisateur introuvable.']];
            }

            if (CampusPermissions::isProtectedSuperAdmin($target) && $newRole !== UserRole::PLATFORM_ADMIN) {
                return [
                    'status' => 422,
                    'payload' => ['message' => 'Le compte principal CentraleTech est un super-administrateur permanent et ne peut pas être retiré.'],
                ];
            }

            if ($newRole === UserRole::STUDENT && ! preg_match('/^[^@\s]+@centrale-casablanca\.ma$/i', $target->email)) {
                return [
                    'status' => 422,
                    'payload' => ['message' => 'Un compte étudiant doit posséder une adresse @centrale-casablanca.ma.'],
                ];
            }

            $nextVersion = $target->session_version + 1;
            $target->forceFill([
                'role' => $newRole,
                'email_verified_at' => $target->email_verified_at ?? now('UTC'),
                'session_version' => $nextVersion,
            ])->save();

            if (config('session.driver') === 'database') {
                $sessionQuery = DB::table('sessions')->where('user_id', $target->id);
                if ($target->id === $actor->id && $request->hasSession()) {
                    $sessionQuery->where('id', '!=', $request->session()->getId());
                }
                $sessionQuery->delete();
            }

            $selfDemoted = $target->id === $actor->id && $newRole !== UserRole::PLATFORM_ADMIN;
            if ($target->id === $actor->id && $request->hasSession()) {
                $request->session()->put('auth_version', $nextVersion);
            }

            return [
                'status' => 200,
                'payload' => [
                    'message' => "Rôle de {$target->email} mis à jour vers {$newRole->value}.",
                    'selfDemoted' => $selfDemoted,
                    'user' => [
                        ...ApiSerializer::user($target->fresh()),
                        'isProtectedSuperAdmin' => CampusPermissions::isProtectedSuperAdmin($target),
                    ],
                ],
            ];
        }, 3);

        return response()->json($result['payload'], $result['status']);
    }

    public function destroyUser(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'currentPassword' => ['required', 'string', new SafePassword],
        ]);

        $actor = $request->user();
        if (! Hash::check($data['currentPassword'], $actor->password)) {
            return response()->json(['message' => 'Votre mot de passe administrateur est incorrect.'], 403);
        }

        $result = DB::transaction(function () use ($id, $actor) {
            $target = User::where('id', $id)->lockForUpdate()->first();
            if (! $target) {
                return ['status' => 404, 'payload' => ['message' => 'Utilisateur introuvable.'], 'selfDeleted' => false];
            }

            if (CampusPermissions::isProtectedSuperAdmin($target)) {
                return [
                    'status' => 422,
                    'payload' => ['message' => 'Le compte principal CentraleTech est permanent et ne peut pas être supprimé.'],
                    'selfDeleted' => false,
                ];
            }

            BlockedSlot::where('created_by_id', $target->id)->delete();
            if (config('session.driver') === 'database') {
                DB::table('sessions')->where('user_id', $target->id)->delete();
            }

            $email = $target->email;
            $selfDeleted = $target->id === $actor->id;
            $target->delete();

            return [
                'status' => 200,
                'payload' => [
                    'message' => "Compte {$email} supprimé.",
                    'selfDeleted' => $selfDeleted,
                ],
                'selfDeleted' => $selfDeleted,
            ];
        }, 3);

        if ($result['selfDeleted']) {
            Auth::logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return response()->json($result['payload'], $result['status']);
    }

    public function retryFailedJobs(): JsonResponse
    {
        Artisan::call('queue:retry', ['id' => ['all']]);

        return response()->json([
            'message' => 'Relance des tâches en échec effectuée.',
            'failedJobs' => DB::table('failed_jobs')->count(),
        ]);
    }

    public function flushFailedJobs(): JsonResponse
    {
        DB::table('failed_jobs')->delete();

        return response()->json([
            'message' => 'Journal des tâches en échec purgé.',
            'failedJobs' => 0,
        ]);
    }
}

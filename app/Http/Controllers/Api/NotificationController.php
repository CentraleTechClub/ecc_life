<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CampusNotification;
use App\Services\ApiSerializer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $items = CampusNotification::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->limit(100)
            ->get()
            ->map(fn (CampusNotification $n) => ApiSerializer::notification($n))
            ->values();

        return response()->json($items);
    }

    public function read(Request $request, int $id): JsonResponse
    {
        CampusNotification::query()
            ->where('user_id', $request->user()->id)
            ->where('id', $id)
            ->update(['read_at' => now('UTC')]);

        return response()->json(['success' => true]);
    }

    public function readAll(Request $request): JsonResponse
    {
        CampusNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now('UTC')]);

        return response()->json(['success' => true]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        CampusNotification::query()
            ->where('user_id', $request->user()->id)
            ->where('id', $id)
            ->delete();

        return response()->json(['success' => true]);
    }
}

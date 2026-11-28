<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\EdtStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EdtController extends Controller
{
    public function current(EdtStorageService $edt): JsonResponse
    {
        return response()->json($edt->currentList());
    }

    public function upload(Request $request, EdtStorageService $edt): JsonResponse
    {
        $data = $request->validate([
            'promo' => ['required', 'string', 'in:1A,2A,3A,B1,B2,B3,B4'],
            'file' => ['required', 'file', 'max:20480', 'mimes:pdf', 'mimetypes:application/pdf'],
        ], [
            'file.max' => 'Le PDF est limité à 20 Mo.',
            'file.mimes' => 'Format PDF requis.',
        ]);

        return response()->json(
            $edt->publish($request->user(), $data['promo'], $request->file('file')),
            201
        );
    }

    public function reset(Request $request, EdtStorageService $edt): JsonResponse
    {
        $data = $request->validate([
            'promo' => ['required', 'string', 'in:1A,2A,3A,B1,B2,B3,B4'],
        ]);

        return response()->json($edt->restore($request->user(), $data['promo']));
    }
}

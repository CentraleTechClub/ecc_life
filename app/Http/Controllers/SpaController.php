<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;

class SpaController extends Controller
{
    public function index(): Response
    {
        return response()
            ->view('app')
            ->header('Cache-Control', 'no-store, private');
    }
}

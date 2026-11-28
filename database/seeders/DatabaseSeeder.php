<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(CampusCatalogueSeeder::class);

        if (app()->environment('local', 'testing') && config('campus.demo_seed_enabled')) {
            $this->call(DemoAccountsSeeder::class);
        }
    }
}

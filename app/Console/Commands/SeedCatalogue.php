<?php

namespace App\Console\Commands;

use Database\Seeders\CampusCatalogueSeeder;
use Illuminate\Console\Command;

class SeedCatalogue extends Command
{
    protected $signature = 'campus:seed-catalogue';

    protected $description = 'Idempotently seed the 5 resource categories and 46 campus resources';

    public function handle(CampusCatalogueSeeder $seeder): int
    {
        $seeder->run();
        $this->info('Campus catalogue seeded (5 categories, 46 resources).');

        return self::SUCCESS;
    }
}

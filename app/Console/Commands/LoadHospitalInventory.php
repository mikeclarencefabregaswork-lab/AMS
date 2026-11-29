<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Ams\HospitalInventory;
use Illuminate\Console\Command;
use LogicException;

final class LoadHospitalInventory extends Command
{
    protected $signature = 'ams:load-inventory';

    protected $description = 'Load a fictional hospital inventory into an empty AMS database';

    public function handle(HospitalInventory $inventory): int
    {
        try {
            $counts = $inventory->load();
        } catch (LogicException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        if ($counts === null) {
            $this->info('The hospital inventory has already been loaded.');

            return self::SUCCESS;
        }

        foreach ($counts as $label => $count) {
            $this->info("Loaded {$count} {$label}.");
        }

        return self::SUCCESS;
    }
}

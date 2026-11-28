<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('campus:expire-invitations')->everyMinute()->withoutOverlapping();

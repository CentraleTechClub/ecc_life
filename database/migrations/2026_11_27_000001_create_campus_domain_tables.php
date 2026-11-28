<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('resource_categories', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('name', 150);
            $table->string('type', 30);
        });

        Schema::create('resources', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->string('code', 50)->unique();
            $table->string('type', 30);
            $table->unsignedInteger('capacity')->default(1);
            $table->string('location', 200)->nullable();
            $table->text('equipment')->nullable();
            $table->string('status', 30)->default('AVAILABLE');
            $table->foreignId('category_id')->constrained('resource_categories')->restrictOnDelete();

            $table->index(['type', 'status']);
        });

        Schema::create('blocked_slots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->string('title', 255);
            $table->dateTime('start_time');
            $table->dateTime('end_time');
            $table->foreignId('created_by_id')->constrained('users')->restrictOnDelete();
            $table->dateTime('created_at');

            $table->index(['resource_id', 'start_time', 'end_time']);
        });

        Schema::create('reservations', function (Blueprint $table) {
            $table->id();
            $table->string('batch_id', 64)->nullable()->index();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('resource_id')->constrained('resources')->cascadeOnDelete();
            $table->dateTime('start_time');
            $table->dateTime('end_time');
            $table->text('purpose')->nullable();
            $table->string('organization', 200)->nullable();
            $table->unsignedInteger('participant_count')->default(1);
            $table->text('equipment_requested')->nullable();
            $table->text('admin_message')->nullable();
            $table->boolean('is_private')->nullable();
            $table->unsignedInteger('required_confirmations')->nullable();
            $table->string('activity_type', 200)->nullable();
            $table->string('contact_phone', 50)->nullable();
            $table->json('equipments')->nullable();
            $table->text('key_pickup_instructions')->nullable();
            $table->string('status', 30)->default('CONFIRMED');
            $table->text('rejection_reason')->nullable();
            $table->foreignId('reviewed_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->dateTime('reviewed_at')->nullable();
            $table->unsignedInteger('revision')->default(0);
            $table->json('review_history')->nullable();
            $table->dateTime('created_at')->nullable();
            $table->dateTime('updated_at')->nullable();

            $table->index(['resource_id', 'start_time', 'end_time'], 'campus_reservation_resource_time');
            $table->index(['user_id', 'status']);
        });

        Schema::create('reservation_participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('reservation_id')->constrained('reservations')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status', 20)->default('PENDING');
            $table->char('confirmation_token_hash', 64)->nullable();
            $table->dateTime('invited_at');
            $table->dateTime('expires_at');
            $table->dateTime('confirmed_at')->nullable();

            $table->unique(['reservation_id', 'user_id'], 'campus_participant_unique');
            $table->index(['user_id', 'reservation_id'], 'campus_participant_user');
        });

        Schema::create('quota_resets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('quota_type', 30);
            $table->unsignedTinyInteger('week_number');
            $table->unsignedSmallInteger('year');
            $table->dateTime('reset_at');
            $table->foreignId('reset_by_id')->nullable()->constrained('users')->nullOnDelete();

            $table->index(['user_id', 'quota_type', 'year', 'week_number', 'reset_at'], 'campus_quota_reset_lookup');
        });

        Schema::create('announcements', function (Blueprint $table) {
            $table->id();
            $table->string('title', 300);
            $table->string('club_name', 150);
            $table->string('club_email', 255)->nullable();
            $table->text('description');
            $table->dateTime('event_date')->nullable();
            $table->string('location', 255)->nullable();
            $table->string('image_url', 500)->nullable();
            $table->string('registration_link', 500)->nullable();
            $table->dateTime('expires_at')->nullable();
            $table->string('font_style', 50)->nullable()->default('normal');
            $table->json('attachments')->nullable();
            $table->json('position')->nullable();
            $table->foreignId('created_by_id')->constrained('users')->cascadeOnDelete();
            $table->dateTime('created_at')->nullable();
            $table->dateTime('updated_at')->nullable();
        });

        Schema::create('campus_edt_versions', function (Blueprint $table) {
            $table->id();
            $table->string('promo', 10);
            $table->string('disk_path', 255)->unique();
            $table->string('file_name', 200);
            $table->unsignedBigInteger('file_size');
            $table->date('week_monday');
            $table->string('uploaded_by', 255);
            $table->dateTime('uploaded_at');

            $table->index(['promo', 'uploaded_at']);
        });

        Schema::create('campus_edts', function (Blueprint $table) {
            $table->string('promo', 10)->primary();
            $table->foreignId('active_version_id')->constrained('campus_edt_versions');
            $table->foreignId('reference_version_id')->constrained('campus_edt_versions');
        });

        Schema::create('campus_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedBigInteger('reservation_id')->nullable();
            $table->string('kind', 40);
            $table->string('title', 200);
            $table->text('message');
            $table->dateTime('read_at')->nullable();
            $table->dateTime('created_at');

            $table->index(['user_id', 'created_at']);
        });

        Schema::create('platform_settings', function (Blueprint $table) {
            $table->string('key', 100)->primary();
            $table->longText('value');
            $table->foreignId('updated_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->dateTime('updated_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_settings');
        Schema::dropIfExists('campus_notifications');
        Schema::dropIfExists('campus_edts');
        Schema::dropIfExists('campus_edt_versions');
        Schema::dropIfExists('announcements');
        Schema::dropIfExists('quota_resets');
        Schema::dropIfExists('reservation_participants');
        Schema::dropIfExists('reservations');
        Schema::dropIfExists('blocked_slots');
        Schema::dropIfExists('resources');
        Schema::dropIfExists('resource_categories');
    }
};

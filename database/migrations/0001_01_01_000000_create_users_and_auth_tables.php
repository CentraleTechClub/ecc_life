<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('email', 255)->unique();
            $table->string('password', 255);
            $table->string('first_name', 100);
            $table->string('last_name', 100);
            $table->string('role', 40)->default('STUDENT');
            $table->string('student_id', 64)->nullable()->unique();
            $table->string('room_number', 64)->nullable();
            $table->dateTime('email_verified_at')->nullable();
            $table->dateTime('terms_accepted_at')->nullable();
            $table->unsignedInteger('session_version')->default(1);
            $table->rememberToken();
            $table->dateTime('created_at')->nullable();
            $table->dateTime('updated_at')->nullable();

            $table->index(['role', 'email_verified_at']);
        });

        Schema::create('email_verification_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->dateTime('created_at');
            $table->dateTime('expires_at');
            $table->dateTime('consumed_at')->nullable();

            $table->index(['user_id', 'consumed_at']);
        });

        Schema::create('password_reset_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->dateTime('created_at');
            $table->dateTime('expires_at');
            $table->dateTime('consumed_at')->nullable();

            $table->index(['user_id', 'consumed_at']);
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_links');
        Schema::dropIfExists('email_verification_links');
        Schema::dropIfExists('users');
    }
};

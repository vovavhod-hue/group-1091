-- =============================================================================
-- Актуальная схема БД для портала группы 24290907/1091 (Supabase / Postgres)
-- Проект: ospxmvliufuxnjajjzwh (region: eu-central-1)
-- Роли: admin (управление ролями и группами) | starosta | deputy | student
-- Пароли и секреты в этом файле НЕ хранятся.
-- =============================================================================

create extension if not exists pgcrypto;

create table if not exists public.groups (
  id text primary key,
  name text not null,
  subtitle text,
  semester_label text not null default 'Осень 2026 · 2 курс',
  parity_reference_date date not null default '2026-09-07',
  telegram_config jsonb not null default '{"botUsername":"","chatId":"","notifyReplacements":true,"notifyHomework":true,"notifyPolls":false}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  group_id text not null references public.groups (id),
  role text not null default 'student' check (role in ('admin', 'starosta', 'deputy', 'student')),
  subgroup smallint not null default 1 check (subgroup in (1, 2)),
  avatar_color text not null default 'bg-indigo-600',
  created_at timestamptz not null default now()
);

-- Для назначения администратора после регистрации выполните в Supabase SQL Editor:
-- update public.profiles set role = 'admin' where email = 'ваша@почта.com';

-- Полные миграции применены напрямую в проект через Supabase MCP:
--   1. initial_group_portal_schema
--   2. seed_group_1091_starter_data
--   3. add_fk_indexes_and_split_rls_policies

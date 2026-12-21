-- =============================================================================
-- Схема базы данных для портала группы 24290907/1091 (Supabase / Postgres)
-- Подключите этот файл позже в Supabase SQL Editor, когда захотите перейти
-- от локального демо-режима к общей облачной БД с реальной авторизацией.
--
-- Соблюдены рекомендации безопасности Supabase:
-- 1. RLS включён на всех таблицах схемы public.
-- 2. Используется TO authenticated / TO anon (без устаревшего auth.role()).
-- 3. Проверки auth.uid() обёрнуты в (select auth.uid()) для производительности.
-- 4. Роль пользователя хранится в таблице profiles и защищена от самоповышения.
-- 5. На UPDATE указаны одновременно USING и WITH CHECK.
-- 6. Проставлены индексы на внешние ключи и поля фильтрации.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Учебные группы (пока только 24290907/1091)
create table if not exists public.groups (
  id text primary key,
  name text not null,
  subtitle text,
  semester_label text not null default 'Осень 2026',
  parity_reference_date date not null default '2026-09-07',
  created_at timestamptz not null default now()
);

insert into public.groups (id, name, subtitle)
values ('24290907/1091', '24290907/1091', 'Основная учебная группа')
on conflict (id) do nothing;

-- 2. Профили пользователей (привязаны к auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  group_id text not null references public.groups (id),
  role text not null default 'student' check (role in ('student', 'starosta')),
  subgroup smallint not null default 1 check (subgroup in (1, 2)),
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_group_id on public.profiles (group_id);

-- Автосоздание профиля при регистрации (роль всегда 'student', нельзя подделать через user_metadata!)
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_group text;
begin
  requested_group := coalesce(new.raw_user_meta_data ->> 'group_id', '24290907/1091');
  if not exists (select 1 from public.groups where id = requested_group) then
    requested_group := '24290907/1091';
  end if;

  insert into public.profiles (id, full_name, email, group_id, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    requested_group,
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Вспомогательные функции в непубличной схеме private
create or replace function private.current_group_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select group_id from public.profiles where id = (select auth.uid());
$$;

create or replace function private.is_starosta_of(target_group text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and group_id = target_group
      and role = 'starosta'
  );
$$;

-- 3. Предметы
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  name text not null,
  short_name text not null,
  teacher text not null,
  color text not null default 'indigo',
  control_type text not null default 'exam' check (control_type in ('exam', 'diff_credit', 'credit')),
  hours_total integer not null default 72
);
create index if not exists idx_subjects_group_id on public.subjects (group_id);

-- 4. Расписание звонков
create table if not exists public.bell_slots (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  pair_number smallint not null,
  start_time time not null,
  end_time time not null,
  break_after_min smallint not null default 15,
  unique (group_id, pair_number)
);

-- 5. Расписание занятий
create table if not exists public.schedule_entries (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 1 and 6),
  pair_number smallint not null check (pair_number between 1 and 8),
  lesson_type text not null check (lesson_type in ('lecture', 'practice', 'lab', 'exam')),
  room text not null,
  building text not null,
  teacher text not null,
  parity text not null default 'both' check (parity in ('both', 'odd', 'even')),
  subgroup smallint check (subgroup in (1, 2)),
  note text
);
create index if not exists idx_schedule_group_day on public.schedule_entries (group_id, day_of_week);
create index if not exists idx_schedule_subject_id on public.schedule_entries (subject_id);

-- 6. Объявления и замены
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  title text not null,
  body text not null,
  kind text not null default 'info' check (kind in ('replacement', 'info', 'urgent')),
  pinned boolean not null default false,
  date_tag date,
  author_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_announcements_group_id on public.announcements (group_id, created_at desc);

-- 7. Оценки
create table if not exists public.grades (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  value smallint not null check (value between 2 and 5),
  label text not null,
  grade_date date not null default current_date,
  weight numeric(4,2) not null default 1.0,
  created_at timestamptz not null default now()
);
create index if not exists idx_grades_group_student on public.grades (group_id, student_id);
create index if not exists idx_grades_subject on public.grades (subject_id);

-- 8. Посещаемость
create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  session_date date not null default current_date,
  pair_number smallint not null,
  topic text
);
create index if not exists idx_att_sessions_group_date on public.attendance_sessions (group_id, session_date desc);

create table if not exists public.attendance_records (
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  group_id text not null references public.groups (id) on delete cascade,
  status text not null check (status in ('P', 'N', 'U', 'O')),
  primary key (session_id, student_id)
);
create index if not exists idx_att_records_student on public.attendance_records (student_id);

-- 9. Домашка и дедлайны
create table if not exists public.homework (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  description text not null default '',
  due_date date not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  link text,
  link_label text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_homework_group_due on public.homework (group_id, due_date);

create table if not exists public.homework_completions (
  homework_id uuid not null references public.homework (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (homework_id, user_id)
);

-- 10. Живая очередь на сдачу лаб
create table if not exists public.lab_topics (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  due_note text
);

create table if not exists public.lab_queue_entries (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  topic_id uuid not null references public.lab_topics (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'current', 'done')),
  comment text,
  joined_at timestamptz not null default now(),
  unique (topic_id, student_id)
);
create index if not exists idx_lab_queue_topic on public.lab_queue_entries (topic_id, joined_at);

-- 11. База материалов
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  category text not null check (category in ('notes', 'guide', 'tickets', 'template', 'other')),
  description text not null default '',
  url text not null,
  format_label text not null default 'LINK',
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_materials_group on public.materials (group_id);

-- 12. Опросы группы
create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups (id) on delete cascade,
  question text not null,
  description text,
  closed boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  text text not null
);

create table if not exists public.poll_votes (
  poll_id uuid not null references public.polls (id) on delete cascade,
  option_id uuid not null references public.poll_options (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (poll_id, user_id)
);

-- =============================================================================
-- Включаем RLS и задаём политики доступа
-- =============================================================================

alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.bell_slots enable row level security;
alter table public.schedule_entries enable row level security;
alter table public.announcements enable row level security;
alter table public.grades enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.homework enable row level security;
alter table public.homework_completions enable row level security;
alter table public.lab_topics enable row level security;
alter table public.lab_queue_entries enable row level security;
alter table public.materials enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

-- Список групп доступен на форме регистрации (anon и authenticated)
grant select on public.groups to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.groups from authenticated;

create policy "groups_public_select" on public.groups
  for select to anon, authenticated
  using (true);

-- Профили: участники своей группы видят список; редактировать можно только себя без смены role
create policy "profiles_select_same_group" on public.profiles
  for select to authenticated
  using (group_id = (select private.current_group_id()));

create policy "profiles_update_own_safe" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
  );

-- Общие справочники группы: чтение для всей группы, изменение только для старосты
create policy "subjects_select" on public.subjects for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "subjects_manage" on public.subjects for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "bells_select" on public.bell_slots for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "bells_manage" on public.bell_slots for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "schedule_select" on public.schedule_entries for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "schedule_manage" on public.schedule_entries for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "announcements_select" on public.announcements for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "announcements_manage" on public.announcements for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

-- Оценки и посещаемость: общий журнал группы (изменяет только староста)
-- При желании сделать личный кабинет замените USING на (student_id = (select auth.uid()) or private.is_starosta_of(group_id))
create policy "grades_select_group" on public.grades for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "grades_manage_starosta" on public.grades for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "att_sessions_select" on public.attendance_sessions for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "att_sessions_manage" on public.attendance_sessions for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "att_records_select" on public.attendance_records for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "att_records_manage" on public.attendance_records for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

-- Домашка: читает группа, правит староста, личные галочки — только свои
create policy "homework_select" on public.homework for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "homework_manage" on public.homework for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "hw_done_own" on public.homework_completions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Очередь на лабы: студенты сами встают/выходят, староста управляет статусами
create policy "lab_topics_select" on public.lab_topics for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "lab_topics_manage" on public.lab_topics for all to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "lab_queue_select" on public.lab_queue_entries for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "lab_queue_insert_self" on public.lab_queue_entries for insert to authenticated
  with check (
    group_id = (select private.current_group_id())
    and student_id = (select auth.uid())
  );
create policy "lab_queue_delete_self_or_starosta" on public.lab_queue_entries for delete to authenticated
  using (
    student_id = (select auth.uid())
    or private.is_starosta_of(group_id)
  );
create policy "lab_queue_update_starosta" on public.lab_queue_entries for update to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

-- Материалы: читает группа, добавлять/удалять может любой участник (или замените на starosta)
create policy "materials_select" on public.materials for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "materials_insert" on public.materials for insert to authenticated
  with check (group_id = (select private.current_group_id()) and added_by = (select auth.uid()));
create policy "materials_delete" on public.materials for delete to authenticated
  using (added_by = (select auth.uid()) or private.is_starosta_of(group_id));

-- Опросы
create policy "polls_select" on public.polls for select to authenticated
  using (group_id = (select private.current_group_id()));
create policy "polls_insert" on public.polls for insert to authenticated
  with check (group_id = (select private.current_group_id()) and created_by = (select auth.uid()));
create policy "polls_manage_starosta" on public.polls for update to authenticated
  using (private.is_starosta_of(group_id))
  with check (private.is_starosta_of(group_id));

create policy "poll_options_select" on public.poll_options for select to authenticated
  using (
    exists (
      select 1 from public.polls p
      where p.id = poll_id and p.group_id = (select private.current_group_id())
    )
  );
create policy "poll_options_insert" on public.poll_options for insert to authenticated
  with check (
    exists (
      select 1 from public.polls p
      where p.id = poll_id
        and p.group_id = (select private.current_group_id())
        and (p.created_by = (select auth.uid()) or private.is_starosta_of(p.group_id))
    )
  );

create policy "poll_votes_select" on public.poll_votes for select to authenticated
  using (
    exists (
      select 1 from public.polls p
      where p.id = poll_id and p.group_id = (select private.current_group_id())
    )
  );
create policy "poll_votes_own" on public.poll_votes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Чтобы назначить первого старосту после его регистрации, выполните вручную в SQL Editor:
-- update public.profiles set role = 'starosta' where email = 'starosta@example.com';

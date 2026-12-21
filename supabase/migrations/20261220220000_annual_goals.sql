-- Vamo Dale!! — Metas anuais (20/12/2026)
-- annual_goals: uma meta por linha (área, alvo, forma de medir).
-- annual_goal_entries: registros de evolução de cada meta.
-- Modos de medição (tracking_mode):
--   sum            soma os registros (ex.: R$ faturados, corridas feitas)
--   snapshot       vale o registro mais recente (ex.: saldo da reserva)
--   pass_fail      cada registro é uma cadeira: 1 = aprovada, 0 = reprovada
--   library_books  conta os livros concluídos na Biblioteca no ano (sem registros manuais)
-- Idempotente: pode ser executada mais de uma vez.

create table if not exists public.annual_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  template_key text,
  area text not null,
  title text not null,
  description text,
  tracking_mode text not null default 'sum'
    check (tracking_mode in ('sum', 'snapshot', 'pass_fail', 'library_books')),
  unit text not null default '',
  start_value numeric not null default 0,
  target_value numeric not null check (target_value > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint annual_goals_template_unique unique (user_id, year, template_key)
);

create index if not exists annual_goals_user_year_idx on public.annual_goals (user_id, year);

create table if not exists public.annual_goal_entries (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.annual_goals(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_date date not null default current_date,
  value numeric not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists annual_goal_entries_goal_idx on public.annual_goal_entries (goal_id, entry_date);

alter table public.annual_goals enable row level security;
alter table public.annual_goal_entries enable row level security;

drop policy if exists "Users manage own annual goals" on public.annual_goals;
create policy "Users manage own annual goals" on public.annual_goals
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own annual goal entries" on public.annual_goal_entries;
create policy "Users manage own annual goal entries" on public.annual_goal_entries
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.annual_goals g where g.id = goal_id and g.user_id = auth.uid())
  );

create or replace function public.touch_annual_goals_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists annual_goals_touch_updated_at on public.annual_goals;
create trigger annual_goals_touch_updated_at
  before update on public.annual_goals
  for each row execute function public.touch_annual_goals_updated_at();

grant select, insert, update, delete on public.annual_goals to authenticated;
grant select, insert, update, delete on public.annual_goal_entries to authenticated;

-- ═══════════════════════════════════════════════
-- AlfaPet — Supabase kurulum betiği
--
-- Supabase panelinde: SQL Editor → New query → bunu yapıştır → Run
-- Bir kez çalıştırmak yeterli. Tekrar çalıştırmak zarar vermez.
-- ═══════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ─────────── Tablolar ───────────

create table if not exists public.records (
  id            uuid primary key default gen_random_uuid(),
  customer_name text        not null,
  phone         text        not null,
  breed         text        not null,
  color         text        not null,
  partner       text        not null,
  note          text        not null default '',
  status        text        not null default 'waiting'
                            check (status in ('waiting', 'matched', 'born')),
  arrived_at    date        not null,
  matched_at    date,
  born_at       date,
  created_by    text        not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists records_status_idx  on public.records (status);
create index if not exists records_matched_idx on public.records (matched_at);

-- Hangi kullanıcı şifresini belirlemiş (giriş ekranı bunu okur)
create table if not exists public.registered_users (
  user_key   text primary key,             -- 'mert' | 'firat' | 'ata'
  email      text not null,
  created_at timestamptz not null default now()
);

-- ─────────── Güvenlik (RLS) ───────────
-- Veriye SADECE aşağıdaki üç e-posta erişebilir.
-- Adresi bulan başka biri kayıt olsa bile hiçbir satır göremez.

alter table public.records          enable row level security;
alter table public.registered_users enable row level security;

create or replace function public.is_alfapet_user()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'email', '') in (
    'mert@alfapet.app',
    'firat@alfapet.app',
    'ata@alfapet.app'
  );
$$;

-- records: üç kullanıcı her şeyi yapabilir, başkası hiçbir şey
drop policy if exists records_rw on public.records;
create policy records_rw on public.records
  for all
  to authenticated
  using      (public.is_alfapet_user())
  with check (public.is_alfapet_user());

-- registered_users: giriş ekranı için herkes okuyabilir (sadece isim listesi),
-- yazma yalnızca kendi hesabı için ve yalnızca üç kullanıcıdan biri tarafından
drop policy if exists reg_read on public.registered_users;
create policy reg_read on public.registered_users
  for select
  to anon, authenticated
  using (true);

drop policy if exists reg_insert on public.registered_users;
create policy reg_insert on public.registered_users
  for insert
  to authenticated
  with check (
    public.is_alfapet_user()
    and email = (auth.jwt() ->> 'email')
  );

-- ─────────── updated_at otomatik ───────────

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists records_touch on public.records;
create trigger records_touch
  before update on public.records
  for each row execute function public.touch_updated_at();

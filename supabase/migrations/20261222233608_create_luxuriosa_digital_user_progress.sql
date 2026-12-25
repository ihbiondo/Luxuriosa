-- User-specific favorites and progress in the Luxuriosa Digital collection.
-- Reconstructed from the live Supabase schema on 2026-12-25.

create table if not exists public.digital_user_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null
    constraint digital_user_progress_card_id_check
    check (card_id ~ '^KS-[0-9]{3}$'),
  is_favorite boolean not null default false,
  last_opened_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

alter table public.digital_user_progress enable row level security;

revoke all on table public.digital_user_progress from public, anon, service_role;
grant select, insert, update, delete on table public.digital_user_progress to authenticated;

drop policy if exists "Users can view own digital progress" on public.digital_user_progress;
create policy "Users can view own digital progress"
  on public.digital_user_progress for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own digital progress" on public.digital_user_progress;
create policy "Users can insert own digital progress"
  on public.digital_user_progress for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own digital progress" on public.digital_user_progress;
create policy "Users can update own digital progress"
  on public.digital_user_progress for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own digital progress" on public.digital_user_progress;
create policy "Users can delete own digital progress"
  on public.digital_user_progress for delete to authenticated
  using (auth.uid() = user_id);

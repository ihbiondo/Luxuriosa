-- Temporarily open the complete Luxuriosa Digital collection to authenticated accounts.
-- Access stays attributable to each Luxuriosa account through digital_user_progress.
-- To close access, run: update public.digital_access_settings set open_access = false where setting_key = 'global';

create table if not exists public.digital_access_settings (
  setting_key text primary key
    constraint digital_access_settings_key_check
    check (setting_key = 'global'),
  open_access boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.digital_access_settings enable row level security;
revoke all on table public.digital_access_settings from public, anon, authenticated;
grant select on table public.digital_access_settings to authenticated;
grant all on table public.digital_access_settings to service_role;

drop policy if exists "Authenticated users read global digital access setting"
  on public.digital_access_settings;
create policy "Authenticated users read global digital access setting"
  on public.digital_access_settings
  for select
  to authenticated
  using (setting_key = 'global');

insert into public.digital_access_settings(setting_key, open_access)
values ('global', true)
on conflict (setting_key)
do update set open_access = true, updated_at = now();

create or replace function public.has_digital_access(p_product_code text default null)
returns boolean
language sql
stable
set search_path to ''
as $function$
  select
    (
      (select auth.uid()) is not null
      and coalesce((
        select s.open_access
        from public.digital_access_settings s
        where s.setting_key = 'global'
      ), false)
    )
    or exists (
      select 1
      from public.user_permissions up
      where up.user_id = (select auth.uid())
        and up.role = 'admin'
    )
    or exists (
      select 1
      from public.digital_entitlements e
      where e.user_id = (select auth.uid())
        and e.revoked_at is null
        and e.starts_at <= now()
        and (e.expires_at is null or e.expires_at > now())
        and (
          e.access_scope = 'all'
          or (
            e.access_scope = 'collection'
            and p_product_code is not null
            and e.product_code = p_product_code
          )
        )
    );
$function$;

revoke all on function public.has_digital_access(text) from public, anon;
grant execute on function public.has_digital_access(text) to authenticated;

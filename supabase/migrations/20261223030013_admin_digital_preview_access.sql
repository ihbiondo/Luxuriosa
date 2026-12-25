-- Administrators can preview all Luxuriosa Digital content without a paid entitlement.
-- The role is read from the protected user_permissions table (never user-editable metadata).
create or replace function public.has_digital_access(p_product_code text default null)
returns boolean
language sql
stable
set search_path to ''
as $function$
  select
    exists (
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

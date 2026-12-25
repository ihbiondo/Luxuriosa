-- Base schema for the Luxuriosa Digital access system.
-- Reconstructed from the live Supabase schema on 2026-12-25.
-- Product rows are seeded inactive; this migration never opens sales.

create table if not exists public.digital_products (
  id uuid primary key default gen_random_uuid(),
  code text not null
    constraint digital_products_code_check
    check (code ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  title text not null,
  product_type text not null
    constraint digital_products_product_type_check
    check (product_type = any (array['subscription'::text, 'collection'::text])),
  description text,
  price_cents integer
    constraint digital_products_price_cents_check
    check (price_cents is null or price_cents >= 0),
  duration_days integer
    constraint digital_products_duration_days_check
    check (duration_days is null or duration_days > 0),
  grants_all_access boolean not null default false,
  active boolean not null default false,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint digital_products_code_key unique (code),
  constraint digital_products_subscription_rules check (
    (product_type = 'subscription' and grants_all_access = true and duration_days is not null)
    or
    (product_type = 'collection' and grants_all_access = false and duration_days is null)
  )
);

create table if not exists public.digital_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  product_id uuid not null references public.digital_products(id) on delete restrict,
  status text not null default 'pending'
    constraint digital_purchases_status_check
    check (status = any (array['pending'::text, 'paid'::text, 'failed'::text, 'canceled'::text, 'refunded'::text, 'review'::text])),
  amount_cents integer not null
    constraint digital_purchases_amount_cents_check
    check (amount_cents >= 0),
  currency text not null default 'BRL'
    constraint digital_purchases_currency_check
    check (currency = 'BRL'),
  provider text not null default 'infinitepay'
    constraint digital_purchases_provider_check
    check (provider = 'infinitepay'),
  order_nsu text not null constraint digital_purchases_order_nsu_key unique,
  invoice_slug text,
  transaction_nsu text,
  checkout_url text,
  paid_amount_cents bigint,
  purchased_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.digital_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  access_scope text not null
    constraint digital_entitlements_access_scope_check
    check (access_scope = any (array['all'::text, 'collection'::text])),
  product_code text
    references public.digital_products(code) on update cascade on delete restrict,
  source_purchase_id uuid not null
    references public.digital_purchases(id) on delete restrict,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint digital_entitlements_scope_check check (
    (access_scope = 'all' and product_code is null)
    or
    (access_scope = 'collection' and product_code is not null)
  )
);

create unique index if not exists digital_products_code_key
  on public.digital_products using btree (code);
create index if not exists digital_purchases_user_created_idx
  on public.digital_purchases using btree (user_id, created_at desc);
create unique index if not exists digital_purchases_transaction_nsu_uidx
  on public.digital_purchases using btree (transaction_nsu)
  where transaction_nsu is not null;
create index if not exists digital_entitlements_user_active_idx
  on public.digital_entitlements using btree (user_id, expires_at)
  where revoked_at is null;

alter table public.digital_products enable row level security;
alter table public.digital_purchases enable row level security;
alter table public.digital_entitlements enable row level security;

revoke all on table public.digital_products, public.digital_purchases, public.digital_entitlements
  from public, anon, authenticated, service_role;
grant select on table public.digital_products to anon, authenticated;
grant select on table public.digital_purchases, public.digital_entitlements to authenticated;
grant all on table public.digital_products, public.digital_purchases, public.digital_entitlements to service_role;

drop policy if exists "Active digital products are readable" on public.digital_products;
create policy "Active digital products are readable"
  on public.digital_products
  for select
  to anon, authenticated
  using (active = true);

drop policy if exists "Users read own digital purchases" on public.digital_purchases;
create policy "Users read own digital purchases"
  on public.digital_purchases
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users read own digital entitlements" on public.digital_entitlements;
create policy "Users read own digital entitlements"
  on public.digital_entitlements
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Initial definition is available before the protected card-content policy is created.
-- The later admin_digital_preview_access migration keeps the same admin-aware behavior.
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

revoke all on function public.has_digital_access(text) from public;
revoke all on function public.has_digital_access(text) from anon;
grant execute on function public.has_digital_access(text) to authenticated;

create or replace function public.confirm_digital_payment(
  p_order_nsu text,
  p_transaction_nsu text,
  p_invoice_slug text,
  p_amount_cents bigint,
  p_paid_amount_cents bigint
)
returns jsonb
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_purchase public.digital_purchases%rowtype;
  v_product public.digital_products%rowtype;
  v_now timestamptz := clock_timestamp();
  v_event_expiry timestamptz;
  v_entitlement_id uuid;
  v_problem text;
begin
  if coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'service_role is required';
  end if;

  if nullif(btrim(coalesce(p_order_nsu,'')), '') is null
     or nullif(btrim(coalesce(p_transaction_nsu,'')), '') is null
     or nullif(btrim(coalesce(p_invoice_slug,'')), '') is null then
    raise exception using errcode = '22023', message = 'payment references are required';
  end if;

  select * into v_purchase
  from public.digital_purchases
  where order_nsu = p_order_nsu
  for update;

  if not found then
    return jsonb_build_object('outcome','not_found');
  end if;

  if v_purchase.status = 'paid' then
    if v_purchase.transaction_nsu = p_transaction_nsu then
      return jsonb_build_object('outcome','duplicate','purchase_id',v_purchase.id);
    end if;
    update public.digital_purchases set status='review', updated_at=v_now where id=v_purchase.id;
    return jsonb_build_object('outcome','review_required','reason','different_transaction_for_paid_purchase');
  end if;

  if v_purchase.status <> 'pending' then
    update public.digital_purchases set status='review', updated_at=v_now where id=v_purchase.id;
    return jsonb_build_object('outcome','review_required','reason','purchase_not_pending');
  end if;

  if p_amount_cents is null or p_paid_amount_cents is null
     or p_amount_cents <> v_purchase.amount_cents
     or p_paid_amount_cents < p_amount_cents then
    update public.digital_purchases
      set status='review', paid_amount_cents=p_paid_amount_cents,
          invoice_slug=p_invoice_slug, updated_at=v_now
      where id=v_purchase.id;
    return jsonb_build_object('outcome','review_required','reason','amount_mismatch');
  end if;

  if exists(select 1 from public.digital_purchases
            where transaction_nsu=p_transaction_nsu and id<>v_purchase.id) then
    update public.digital_purchases set status='review', updated_at=v_now where id=v_purchase.id;
    return jsonb_build_object('outcome','review_required','reason','transaction_already_used');
  end if;

  select * into v_product from public.digital_products where id=v_purchase.product_id;
  if not found then
    update public.digital_purchases set status='review', updated_at=v_now where id=v_purchase.id;
    return jsonb_build_object('outcome','review_required','reason','product_missing');
  end if;

  update public.digital_purchases
    set status='paid', transaction_nsu=p_transaction_nsu, invoice_slug=p_invoice_slug,
        paid_amount_cents=p_paid_amount_cents, purchased_at=v_now, updated_at=v_now
    where id=v_purchase.id;

  if v_product.product_type='subscription' and v_product.grants_all_access then
    select id, expires_at into v_entitlement_id, v_event_expiry
    from public.digital_entitlements
    where user_id=v_purchase.user_id and access_scope='all' and revoked_at is null
    order by expires_at desc nulls first
    limit 1
    for update;

    if v_entitlement_id is null then
      insert into public.digital_entitlements(user_id,access_scope,product_code,source_purchase_id,starts_at,expires_at)
      values(v_purchase.user_id,'all',null,v_purchase.id,v_now,v_now + make_interval(days=>v_product.duration_days))
      returning id into v_entitlement_id;
    else
      update public.digital_entitlements
        set source_purchase_id=v_purchase.id,
            expires_at=case when v_event_expiry is null then null
              else greatest(v_event_expiry,v_now) + make_interval(days=>v_product.duration_days) end
        where id=v_entitlement_id;
    end if;
  elsif v_product.product_type='collection' then
    insert into public.digital_entitlements(user_id,access_scope,product_code,source_purchase_id,starts_at,expires_at)
    values(v_purchase.user_id,'collection',v_product.code,v_purchase.id,v_now,null)
    on conflict do nothing;
  else
    update public.digital_purchases set status='review', updated_at=v_now where id=v_purchase.id;
    return jsonb_build_object('outcome','review_required','reason','unsupported_product_rules');
  end if;

  return jsonb_build_object('outcome','paid','purchase_id',v_purchase.id,'entitlement_id',v_entitlement_id);
exception when unique_violation then
  update public.digital_purchases set status='review', updated_at=clock_timestamp()
  where order_nsu=p_order_nsu and status='pending';
  return jsonb_build_object('outcome','review_required','reason','unique_constraint_conflict');
end;
$function$;

revoke all on function public.confirm_digital_payment(text, text, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.confirm_digital_payment(text, text, text, bigint, bigint) to service_role;

-- Seed the live catalog with sales disabled. On an existing installation,
-- this does not overwrite active state or customer/payment data.
insert into public.digital_products
  (code,title,product_type,description,price_cents,duration_days,grants_all_access,active,display_order)
values
  ('digital-mensal-2026','Luxuriosa Digital — Mensal','subscription',
   'Acesso à biblioteca digital por 30 dias, mediante pagamento único.',
   1490,30,true,false,1),
  ('digital-anual-2026','Luxuriosa Digital — Anual','subscription',
   'Acesso à biblioteca digital por 365 dias, mediante pagamento único.',
   11900,365,true,false,2),
  ('kama-sutra-vol-01','Kama Sutra Digital — 48 Essenciais','collection',
   'Volume 01 com 48 cartas autorais contemporâneas de posturas e formações de intimidade, para uma a sete pessoas.',
   null,null,false,false,10)
on conflict (code) do nothing;

update public.digital_products
set description='Acesso à biblioteca digital por 30 dias, mediante pagamento único.',
    updated_at=now()
where code='digital-mensal-2026' and active=false;

update public.digital_products
set description='Acesso à biblioteca digital por 365 dias, mediante pagamento único.',
    updated_at=now()
where code='digital-anual-2026' and active=false;

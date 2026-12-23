-- Assinaturas recorrentes da Luxuriosa Digital via Asaas.
-- A InfinitePay continua responsável somente pelo checkout de produtos da loja.

create table public.digital_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  product_code text not null references public.digital_products(code) on update cascade on delete restrict,
  provider text not null default 'asaas' check (provider = 'asaas'),
  cycle text not null check (cycle in ('MONTHLY', 'YEARLY')),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'checkout_pending'
    check (status in (
      'checkout_pending', 'awaiting_payment', 'active', 'past_due',
      'paused', 'canceled', 'expired', 'failed', 'suspended', 'review'
    )),
  provider_checkout_id text unique,
  provider_checkout_url text,
  provider_customer_id text,
  provider_subscription_id text unique,
  current_period_started_at timestamptz,
  current_period_ends_at timestamptz,
  last_payment_id text,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint digital_subscriptions_product_cycle_check check (
    (product_code = 'digital-mensal-2026' and cycle = 'MONTHLY')
    or (product_code = 'digital-anual-2026' and cycle = 'YEARLY')
  )
);

create index digital_subscriptions_user_created_idx
  on public.digital_subscriptions(user_id, created_at desc);
create index digital_subscriptions_customer_idx
  on public.digital_subscriptions(provider_customer_id)
  where provider_customer_id is not null;

create unique index digital_subscriptions_one_open_per_user_uidx
  on public.digital_subscriptions(user_id)
  where status in ('checkout_pending', 'awaiting_payment', 'active', 'past_due', 'paused');

create table public.digital_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.digital_subscriptions(id) on delete restrict,
  provider_payment_id text not null unique,
  amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'overdue', 'failed', 'canceled', 'refunded', 'chargeback', 'review')),
  due_date date,
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index digital_subscription_payments_subscription_idx
  on public.digital_subscription_payments(subscription_id, created_at desc);

create table public.digital_subscription_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique,
  event_name text not null,
  status text not null default 'received'
    check (status in ('received', 'processed', 'unmatched', 'review')),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.digital_subscriptions enable row level security;
alter table public.digital_subscription_payments enable row level security;
alter table public.digital_subscription_webhook_events enable row level security;

revoke all on table public.digital_subscriptions from public, anon, authenticated;
revoke all on table public.digital_subscription_payments from public, anon, authenticated;
revoke all on table public.digital_subscription_webhook_events from public, anon, authenticated;

grant select on table public.digital_subscriptions to authenticated;
grant select on table public.digital_subscription_payments to authenticated;
grant all on table public.digital_subscriptions to service_role;
grant all on table public.digital_subscription_payments to service_role;
grant all on table public.digital_subscription_webhook_events to service_role;

create policy "Users read own digital subscriptions"
on public.digital_subscriptions
for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users read own digital subscription payments"
on public.digital_subscription_payments
for select to authenticated
using (
  exists (
    select 1
    from public.digital_subscriptions s
    where s.id = subscription_id
      and s.user_id = (select auth.uid())
  )
);

create or replace function public.has_digital_access(p_product_code text default null)
returns boolean
language sql
stable
set search_path to 'pg_catalog'
as $function$
  select
    exists (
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
    )
    or exists (
      select 1
      from public.digital_subscriptions s
      where s.user_id = (select auth.uid())
        and s.status in ('active', 'past_due', 'paused', 'canceled')
        and s.current_period_started_at <= now()
        and s.current_period_ends_at > now()
    );
$function$;

create or replace function public.process_asaas_digital_subscription_event(
  p_event_id text,
  p_event_name text,
  p_checkout_id text default null,
  p_checkout_external_reference text default null,
  p_customer_id text default null,
  p_subscription_id text default null,
  p_subscription_external_reference text default null,
  p_subscription_status text default null,
  p_payment_id text default null,
  p_payment_status text default null,
  p_amount_cents bigint default null,
  p_due_date date default null,
  p_paid_at timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path to 'pg_catalog'
as $function$
declare
  v_event_row_id uuid;
  v_event_status text;
  v_sub public.digital_subscriptions%rowtype;
  v_product public.digital_products%rowtype;
  v_payment public.digital_subscription_payments%rowtype;
  v_paid_at timestamptz;
  v_period_base timestamptz;
  v_period_end timestamptz;
  v_metadata jsonb;
begin
  if coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  ) <> 'service_role' then
    raise exception using errcode = '42501', message = 'service_role is required';
  end if;

  if nullif(btrim(coalesce(p_event_id, '')), '') is null
     or nullif(btrim(coalesce(p_event_name, '')), '') is null then
    raise exception using errcode = '22023', message = 'Asaas event reference is required';
  end if;

  v_metadata := jsonb_strip_nulls(jsonb_build_object(
    'checkout_id', p_checkout_id,
    'customer_id', p_customer_id,
    'subscription_id', p_subscription_id,
    'payment_id', p_payment_id
  ));

  insert into public.digital_subscription_webhook_events(
    provider_event_id, event_name, status, metadata
  )
  values (p_event_id, p_event_name, 'received', v_metadata)
  on conflict (provider_event_id) do nothing
  returning id into v_event_row_id;

  if v_event_row_id is null then
    select id, status into v_event_row_id, v_event_status
    from public.digital_subscription_webhook_events
    where provider_event_id = p_event_id
    for update;

    if v_event_status in ('processed', 'review') then
      return jsonb_build_object('outcome', 'duplicate');
    end if;

    update public.digital_subscription_webhook_events
      set status = 'received', processed_at = null, metadata = v_metadata
    where id = v_event_row_id;
  end if;

  if p_event_name in ('CHECKOUT_CREATED', 'CHECKOUT_PAID', 'CHECKOUT_CANCELED', 'CHECKOUT_EXPIRED') then
    select * into v_sub
    from public.digital_subscriptions
    where (p_checkout_id is not null and provider_checkout_id = p_checkout_id)
       or (p_checkout_external_reference is not null and id::text = p_checkout_external_reference)
    order by created_at desc
    limit 1
    for update;

    if not found then
      update public.digital_subscription_webhook_events
        set status = 'unmatched', processed_at = clock_timestamp()
      where id = v_event_row_id;
      return jsonb_build_object('outcome', 'unmatched_checkout');
    end if;

    if p_event_name = 'CHECKOUT_CREATED' then
      update public.digital_subscriptions
        set provider_checkout_id = coalesce(provider_checkout_id, p_checkout_id),
            updated_at = clock_timestamp()
      where id = v_sub.id;
    elsif p_event_name = 'CHECKOUT_PAID' then
      update public.digital_subscriptions
        set provider_customer_id = coalesce(p_customer_id, provider_customer_id),
            status = case when status = 'checkout_pending' then 'awaiting_payment' else status end,
            updated_at = clock_timestamp()
      where id = v_sub.id;
    elsif p_event_name = 'CHECKOUT_CANCELED' then
      update public.digital_subscriptions
        set status = 'canceled',
            canceled_at = coalesce(canceled_at, clock_timestamp()),
            updated_at = clock_timestamp()
      where id = v_sub.id and status in ('checkout_pending', 'awaiting_payment');
    elsif p_event_name = 'CHECKOUT_EXPIRED' then
      update public.digital_subscriptions
        set status = 'expired', updated_at = clock_timestamp()
      where id = v_sub.id and status = 'checkout_pending';
    end if;

  elsif p_event_name in ('SUBSCRIPTION_CREATED', 'SUBSCRIPTION_UPDATED', 'SUBSCRIPTION_INACTIVATED', 'SUBSCRIPTION_DELETED') then
    select * into v_sub
    from public.digital_subscriptions
    where (p_subscription_id is not null and provider_subscription_id = p_subscription_id)
       or (p_subscription_external_reference is not null and id::text = p_subscription_external_reference)
       or (p_customer_id is not null and provider_customer_id = p_customer_id)
    order by created_at desc
    limit 1
    for update;

    if not found then
      update public.digital_subscription_webhook_events
        set status = 'unmatched', processed_at = clock_timestamp()
      where id = v_event_row_id;
      return jsonb_build_object('outcome', 'unmatched_subscription');
    end if;

    if v_sub.provider_subscription_id is not null
       and p_subscription_id is not null
       and v_sub.provider_subscription_id <> p_subscription_id then
      update public.digital_subscriptions
        set status = 'review', updated_at = clock_timestamp()
      where id = v_sub.id;
      update public.digital_subscription_webhook_events
        set status = 'review', processed_at = clock_timestamp()
      where id = v_event_row_id;
      return jsonb_build_object('outcome', 'review_required', 'reason', 'subscription_id_mismatch');
    end if;

    update public.digital_subscriptions
      set provider_subscription_id = coalesce(p_subscription_id, provider_subscription_id),
          provider_customer_id = coalesce(p_customer_id, provider_customer_id),
          status = case
            when p_event_name = 'SUBSCRIPTION_DELETED' then 'canceled'
            when p_event_name = 'SUBSCRIPTION_INACTIVATED' or p_subscription_status = 'INACTIVE' then 'paused'
            when p_subscription_status = 'ACTIVE'
              and current_period_ends_at > now()
              and status in ('paused', 'past_due') then 'active'
            else status
          end,
          canceled_at = case
            when p_event_name = 'SUBSCRIPTION_DELETED' then coalesce(canceled_at, clock_timestamp())
            else canceled_at
          end,
          updated_at = clock_timestamp()
    where id = v_sub.id;

  elsif left(p_event_name, 8) = 'PAYMENT_' then
    select * into v_sub
    from public.digital_subscriptions
    where (p_subscription_id is not null and provider_subscription_id = p_subscription_id)
       or (
         p_subscription_id is null
         and p_customer_id is not null
         and provider_customer_id = p_customer_id
         and status in ('checkout_pending', 'awaiting_payment', 'active', 'past_due', 'paused', 'canceled')
       )
    order by created_at desc
    limit 1
    for update;

    if not found then
      update public.digital_subscription_webhook_events
        set status = 'unmatched', processed_at = clock_timestamp()
      where id = v_event_row_id;
      return jsonb_build_object('outcome', 'unmatched_payment');
    end if;

    if p_payment_id is null then
      update public.digital_subscription_webhook_events
        set status = 'unmatched', processed_at = clock_timestamp()
      where id = v_event_row_id;
      return jsonb_build_object('outcome', 'missing_payment_id');
    end if;

    select * into v_payment
    from public.digital_subscription_payments
    where provider_payment_id = p_payment_id
    for update;

    if found and v_payment.subscription_id <> v_sub.id then
      update public.digital_subscriptions
        set status = 'review', updated_at = clock_timestamp()
      where id = v_sub.id;
      update public.digital_subscription_webhook_events
        set status = 'review', processed_at = clock_timestamp()
      where id = v_event_row_id;
      return jsonb_build_object('outcome', 'review_required', 'reason', 'payment_id_reused');
    end if;

    if p_event_name = 'PAYMENT_CREATED' then
      insert into public.digital_subscription_payments(
        subscription_id, provider_payment_id, amount_cents, status, due_date
      )
      values (
        v_sub.id, p_payment_id, coalesce(p_amount_cents, 0), 'pending', p_due_date
      )
      on conflict (provider_payment_id) do update
        set due_date = coalesce(excluded.due_date, public.digital_subscription_payments.due_date),
            updated_at = clock_timestamp();

    elsif p_event_name in ('PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED') then
      if p_payment_status not in ('CONFIRMED', 'RECEIVED') then
        update public.digital_subscription_webhook_events
          set status = 'processed', processed_at = clock_timestamp()
        where id = v_event_row_id;
        return jsonb_build_object('outcome', 'payment_not_confirmed');
      end if;

      if p_amount_cents is null or p_amount_cents <> v_sub.amount_cents then
        insert into public.digital_subscription_payments(
          subscription_id, provider_payment_id, amount_cents, status, due_date
        )
        values (
          v_sub.id, p_payment_id, coalesce(p_amount_cents, 0), 'review', p_due_date
        )
        on conflict (provider_payment_id) do update
          set status = 'review', updated_at = clock_timestamp();

        update public.digital_subscriptions
          set status = 'review', updated_at = clock_timestamp()
        where id = v_sub.id;
        update public.digital_subscription_webhook_events
          set status = 'review', processed_at = clock_timestamp()
        where id = v_event_row_id;
        return jsonb_build_object('outcome', 'review_required', 'reason', 'amount_mismatch');
      end if;

      if v_payment.id is not null and v_payment.status = 'paid' then
        update public.digital_subscription_webhook_events
          set status = 'processed', processed_at = clock_timestamp()
        where id = v_event_row_id;
        return jsonb_build_object('outcome', 'duplicate_payment');
      end if;

      insert into public.digital_subscription_payments(
        subscription_id, provider_payment_id, amount_cents, status, due_date, paid_at
      )
      values (
        v_sub.id, p_payment_id, p_amount_cents, 'paid', p_due_date,
        coalesce(p_paid_at, clock_timestamp())
      )
      on conflict (provider_payment_id) do update
        set amount_cents = excluded.amount_cents,
            status = 'paid',
            due_date = coalesce(excluded.due_date, public.digital_subscription_payments.due_date),
            paid_at = coalesce(excluded.paid_at, public.digital_subscription_payments.paid_at),
            updated_at = clock_timestamp();

      select * into v_product
      from public.digital_products
      where code = v_sub.product_code;

      if not found then
        update public.digital_subscriptions
          set status = 'review', updated_at = clock_timestamp()
        where id = v_sub.id;
        update public.digital_subscription_webhook_events
          set status = 'review', processed_at = clock_timestamp()
        where id = v_event_row_id;
        return jsonb_build_object('outcome', 'review_required', 'reason', 'product_missing');
      end if;

      v_paid_at := coalesce(p_paid_at, clock_timestamp());
      v_period_base := case
        when v_sub.current_period_ends_at is null then v_paid_at
        when v_sub.current_period_ends_at > v_paid_at then v_sub.current_period_ends_at
        else v_paid_at
      end;
      v_period_end := case
        when v_sub.cycle = 'MONTHLY' then v_period_base + interval '1 month'
        else v_period_base + interval '1 year'
      end;

      update public.digital_subscriptions
        set status = case when canceled_at is null then 'active' else 'canceled' end,
            current_period_started_at = case
              when current_period_ends_at is null or current_period_ends_at <= v_paid_at
                then v_paid_at
              else coalesce(current_period_started_at, v_paid_at)
            end,
            current_period_ends_at = v_period_end,
            provider_subscription_id = coalesce(p_subscription_id, provider_subscription_id),
            provider_customer_id = coalesce(p_customer_id, provider_customer_id),
            last_payment_id = p_payment_id,
            updated_at = clock_timestamp()
      where id = v_sub.id;

    elsif p_event_name in ('PAYMENT_OVERDUE', 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED') then
      insert into public.digital_subscription_payments(
        subscription_id, provider_payment_id, amount_cents, status, due_date
      )
      values (
        v_sub.id, p_payment_id, coalesce(p_amount_cents, 0),
        case when p_event_name = 'PAYMENT_OVERDUE' then 'overdue' else 'failed' end,
        p_due_date
      )
      on conflict (provider_payment_id) do update
        set status = excluded.status, due_date = coalesce(excluded.due_date, public.digital_subscription_payments.due_date),
            updated_at = clock_timestamp();

      update public.digital_subscriptions
        set status = case when canceled_at is null then 'past_due' else 'canceled' end,
            updated_at = clock_timestamp()
      where id = v_sub.id
        and status not in ('suspended', 'review', 'canceled');

    elsif p_event_name in (
      'PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED',
      'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_RECEIVED_IN_CASH_UNDONE'
    ) then
      update public.digital_subscription_payments
        set status = case
          when p_event_name = 'PAYMENT_CHARGEBACK_REQUESTED' then 'chargeback'
          else 'refunded'
        end,
        refunded_at = clock_timestamp(),
        updated_at = clock_timestamp()
      where provider_payment_id = p_payment_id
        and subscription_id = v_sub.id;

      if v_sub.last_payment_id = p_payment_id then
        update public.digital_subscriptions
          set status = 'suspended',
              current_period_ends_at = least(coalesce(current_period_ends_at, now()), now()),
              updated_at = clock_timestamp()
        where id = v_sub.id;
      end if;

    elsif p_event_name = 'PAYMENT_DELETED' then
      update public.digital_subscription_payments
        set status = 'canceled', updated_at = clock_timestamp()
      where provider_payment_id = p_payment_id
        and subscription_id = v_sub.id;
    end if;
  end if;

  update public.digital_subscription_webhook_events
    set status = 'processed', processed_at = clock_timestamp()
  where id = v_event_row_id;

  return jsonb_build_object('outcome', 'processed');
end;
$function$;

revoke all on function public.process_asaas_digital_subscription_event(
  text, text, text, text, text, text, text, text, text, text, bigint, date, timestamptz
) from public, anon, authenticated;
grant execute on function public.process_asaas_digital_subscription_event(
  text, text, text, text, text, text, text, text, text, text, bigint, date, timestamptz
) to service_role;

create table public.customer_carts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint customer_carts_items_array_check
    check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 80)
);

alter table public.customer_carts enable row level security;

revoke all on table public.customer_carts from public, anon, authenticated;
grant select, insert, update on table public.customer_carts to authenticated;

create policy customer_carts_select_own
  on public.customer_carts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy customer_carts_insert_own
  on public.customer_carts
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy customer_carts_update_own
  on public.customer_carts
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.set_customer_carts_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_customer_carts_updated_at() from public, anon, authenticated;

create trigger customer_carts_set_updated_at
before insert or update on public.customer_carts
for each row
execute function public.set_customer_carts_updated_at();

comment on table public.customer_carts is
  'Carrinho persistente da conta do cliente. Dados funcionais para continuar compras entre dispositivos; separado de métricas e consentimento analítico.';
comment on column public.customer_carts.items is
  'Array mínimo de itens: id do produto, quantidade e variante do kit quando aplicável. Preços e disponibilidade são sempre revalidados pelo catálogo no acesso e no pedido.';

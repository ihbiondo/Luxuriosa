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

drop trigger if exists customer_carts_set_updated_at on public.customer_carts;
create trigger customer_carts_set_updated_at
before insert or update on public.customer_carts
for each row
execute function public.set_customer_carts_updated_at();

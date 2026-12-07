drop policy if exists customer_carts_delete_own on public.customer_carts;
revoke delete on table public.customer_carts from authenticated;
drop function if exists public.delete_my_customer_cart();

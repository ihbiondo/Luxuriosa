-- Revogação: permite ao usuário apagar apenas seu próprio carrinho,
-- mesmo depois que o consentimento retirou a visibilidade via política SELECT.
create or replace function public.delete_my_customer_cart()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.';
  end if;

  delete from public.customer_carts
  where user_id = v_user_id;
end;
$function$;

revoke all on function public.delete_my_customer_cart() from public, anon;
grant execute on function public.delete_my_customer_cart() to authenticated;

comment on function public.delete_my_customer_cart() is
  'Apaga exclusivamente o carrinho pertencente ao usuário autenticado, inclusive após revogação do consentimento de sincronização.';

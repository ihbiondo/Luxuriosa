-- A sincronização do carrinho contém categorias de produtos que podem revelar
-- dados pessoais sensíveis. O opt-in específico deve ser aplicado no banco,
-- não apenas pela interface do navegador.

drop policy if exists customer_carts_select_own on public.customer_carts;
create policy customer_carts_select_own
  on public.customer_carts
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.account_data_consents consent
      where consent.user_id = (select auth.uid())
        and consent.purpose = 'account_cart_sync'
        and consent.id = (
          select latest.id
          from public.account_data_consents latest
          where latest.user_id = (select auth.uid())
            and latest.purpose = 'account_cart_sync'
          order by latest.created_at desc, latest.id desc
          limit 1
        )
        and consent.granted = true
        and consent.consent_text_version = 'luxuriosa-account-cart-sync-v1-2026-12'
    )
  );

drop policy if exists customer_carts_insert_own on public.customer_carts;
create policy customer_carts_insert_own
  on public.customer_carts
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.account_data_consents consent
      where consent.user_id = (select auth.uid())
        and consent.purpose = 'account_cart_sync'
        and consent.id = (
          select latest.id
          from public.account_data_consents latest
          where latest.user_id = (select auth.uid())
            and latest.purpose = 'account_cart_sync'
          order by latest.created_at desc, latest.id desc
          limit 1
        )
        and consent.granted = true
        and consent.consent_text_version = 'luxuriosa-account-cart-sync-v1-2026-12'
    )
  );

drop policy if exists customer_carts_update_own on public.customer_carts;
create policy customer_carts_update_own
  on public.customer_carts
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.account_data_consents consent
      where consent.user_id = (select auth.uid())
        and consent.purpose = 'account_cart_sync'
        and consent.id = (
          select latest.id
          from public.account_data_consents latest
          where latest.user_id = (select auth.uid())
            and latest.purpose = 'account_cart_sync'
          order by latest.created_at desc, latest.id desc
          limit 1
        )
        and consent.granted = true
        and consent.consent_text_version = 'luxuriosa-account-cart-sync-v1-2026-12'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.account_data_consents consent
      where consent.user_id = (select auth.uid())
        and consent.purpose = 'account_cart_sync'
        and consent.id = (
          select latest.id
          from public.account_data_consents latest
          where latest.user_id = (select auth.uid())
            and latest.purpose = 'account_cart_sync'
          order by latest.created_at desc, latest.id desc
          limit 1
        )
        and consent.granted = true
        and consent.consent_text_version = 'luxuriosa-account-cart-sync-v1-2026-12'
    )
  );

-- A política de DELETE continua limitada ao próprio usuário, sem exigir
-- consentimento ativo, para permitir a revogação com remoção do snapshot salvo.

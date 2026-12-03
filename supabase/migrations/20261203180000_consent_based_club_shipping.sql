-- A participação usada para o frete decorre da conta autenticada e do consentimento
-- vigente para compartilhamento de indicadores agregados e anonimizados.
-- Não exige perfil completo nem registro separado em club_memberships.

create or replace function private.get_club_membership_state()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_profile_state jsonb;
  v_latest_consent record;
  v_is_member boolean := false;
begin
  if v_user_id is null then
    raise exception 'Entre na sua conta para consultar o Clube.' using errcode = '28000';
  end if;

  v_profile_state := private.club_profile_completeness(v_user_id);

  select c.granted, c.consent_text_version, c.created_at
    into v_latest_consent
  from public.account_data_consents c
  where c.user_id = v_user_id
    and c.purpose = 'aggregated_insights_sharing'
  order by c.created_at desc, c.id desc
  limit 1;

  v_is_member := coalesce(v_latest_consent.granted, false)
    and v_latest_consent.consent_text_version = 'luxuriosa-account-data-v2-2026-11';

  return jsonb_build_object(
    'is_member', v_is_member,
    'membership_active', v_is_member,
    'joined_at', case when v_is_member then v_latest_consent.created_at else null end,
    'profile_complete', coalesce((v_profile_state ->> 'profile_complete')::boolean, false),
    'profile_missing_fields', coalesce(v_profile_state -> 'profile_missing_fields', '[]'::jsonb),
    'personalization', coalesce((
      select c.granted from public.account_data_consents c
      where c.user_id = v_user_id and c.purpose = 'experience_personalization'
      order by c.created_at desc, c.id desc limit 1
    ), false),
    'anonymous_statistics', v_is_member,
    'whatsapp_marketing', coalesce((
      select c.granted from public.contact_consents c
      where c.user_id = v_user_id and c.channel = 'whatsapp' and c.purpose = 'marketing'
      order by c.created_at desc, c.id desc limit 1
    ), false)
  );
end;
$function$;

create or replace function public.get_checkout_delivery_quote(
  p_city text,
  p_district text default null,
  p_state text default 'SP',
  p_fulfillment_type text default 'express'
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_latest_consent record;
  v_is_member boolean := false;
  v_city text := translate(
    lower(btrim(coalesce(p_city, ''))),
    'áàãâäéèêëíìîïóòõôöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  v_district text := translate(
    lower(btrim(coalesce(p_district, ''))),
    'áàãâäéèêëíìîïóòõôöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  v_state text := upper(btrim(coalesce(p_state, '')));
  v_locality text;
  v_standard_fee numeric(8,2);
  v_member_fee numeric(8,2);
  v_fee numeric(8,2);
  v_toll_included boolean := false;
begin
  if lower(btrim(coalesce(p_fulfillment_type, 'express'))) = 'pickup' then
    return jsonb_build_object(
      'fee', 0,
      'fee_cents', 0,
      'locality', 'Retirada agendada em Bauru',
      'toll_included', false,
      'is_member_rate', false,
      'requires_confirmation', false
    );
  end if;

  if lower(btrim(coalesce(p_fulfillment_type, 'express'))) <> 'express' then
    raise exception 'Modalidade de recebimento inválida.' using errcode = '22023';
  end if;

  if v_user_id is not null then
    select c.granted, c.consent_text_version
      into v_latest_consent
    from public.account_data_consents c
    where c.user_id = v_user_id
      and c.purpose = 'aggregated_insights_sharing'
    order by c.created_at desc, c.id desc
    limit 1;

    v_is_member := coalesce(v_latest_consent.granted, false)
      and v_latest_consent.consent_text_version = 'luxuriosa-account-data-v2-2026-11';
  end if;

  if v_state <> 'SP' then
    return jsonb_build_object(
      'fee', null,
      'fee_cents', null,
      'locality', nullif(btrim(coalesce(p_city, '')), ''),
      'toll_included', false,
      'is_member_rate', false,
      'requires_confirmation', true
    );
  end if;

  if (v_city = 'bauru' and v_district = 'tibirica') or v_city = 'tibirica' then
    v_locality := 'Tibiriçá';
    v_standard_fee := 20.00;
    v_member_fee := 17.50;
  elsif v_city = 'bauru' then
    v_locality := 'Bauru';
    v_standard_fee := 15.00;
    v_member_fee := 12.00;
  elsif v_city in ('agudos', 'piratininga', 'pederneiras') then
    v_locality := case v_city
      when 'agudos' then 'Agudos'
      when 'piratininga' then 'Piratininga'
      else 'Pederneiras'
    end;
    v_standard_fee := 25.00;
    v_member_fee := 20.00;
  elsif v_city in ('lencois paulista', 'borebi') then
    v_locality := case v_city when 'borebi' then 'Borebi' else 'Lençóis Paulista' end;
    v_standard_fee := 50.00;
    v_member_fee := 45.00;
    v_toll_included := true;
  else
    return jsonb_build_object(
      'fee', null,
      'fee_cents', null,
      'locality', nullif(btrim(coalesce(p_city, '')), ''),
      'toll_included', false,
      'is_member_rate', false,
      'requires_confirmation', true
    );
  end if;

  v_fee := case when v_is_member then v_member_fee else v_standard_fee end;

  return jsonb_build_object(
    'fee', v_fee,
    'fee_cents', round(v_fee * 100)::integer,
    'locality', v_locality,
    'toll_included', v_toll_included,
    'is_member_rate', v_is_member,
    'requires_confirmation', false
  );
end;
$function$;

revoke all on function public.get_checkout_delivery_quote(text, text, text, text) from public;
grant execute on function public.get_checkout_delivery_quote(text, text, text, text) to anon, authenticated;


-- Mantém os valores legados de gestão alinhados com a tarifa diferenciada vigente.
update public.fulfillment_sla_rules
set club_delivery_fee_cents = case city_normalized
  when 'bauru' then 1200
  when 'agudos' then 2000
  when 'piratininga' then 2000
  when 'pederneiras' then 2000
  when 'lencois paulista' then 4500
  when 'borebi' then 4500
  else club_delivery_fee_cents
end,
updated_at = now()
where state = 'SP'
  and fulfillment_mode = 'delivery'
  and city_normalized in ('bauru','agudos','piratininga','pederneiras','lencois paulista','borebi');

comment on function public.get_checkout_delivery_quote(text, text, text, text) is
  'Calcula o frete no servidor. Clientes anônimos recebem apenas a tarifa normal; a tarifa diferenciada exige sessão autenticada e consentimento de compartilhamento vigente.';

begin;

select plan(28);

select is((select delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'bauru'), 1500::bigint, 'Bauru sem Clube custa R$ 15');
select is((select club_delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'bauru'), 1200, 'Bauru com Clube custa R$ 12');

select is((select delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'agudos'), 2500::bigint, 'Agudos sem Clube custa R$ 25');
select is((select club_delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'agudos'), 2000, 'Agudos com Clube custa R$ 20');

select is((select delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'pederneiras'), 2500::bigint, 'Pederneiras sem Clube custa R$ 25');
select is((select club_delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'pederneiras'), 2000, 'Pederneiras com Clube custa R$ 20');

select is((select delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'piratininga'), 2500::bigint, 'Piratininga sem Clube custa R$ 25');
select is((select club_delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'piratininga'), 2000, 'Piratininga com Clube custa R$ 20');

select is((select delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'lencois paulista'), 5000::bigint, 'Lençóis Paulista sem Clube custa R$ 50');
select is((select club_delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'lencois paulista'), 4500, 'Lençóis Paulista com Clube custa R$ 45');

select is((select delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'borebi'), 5000::bigint, 'Borebi sem Clube custa R$ 50');
select is((select club_delivery_fee_cents from public.fulfillment_sla_rules where city_normalized = 'borebi'), 4500, 'Borebi com Clube custa R$ 45');
select is((select automatic_payment_enabled from public.fulfillment_sla_rules where city_normalized = 'borebi'), false, 'Pagamento automático de Borebi permanece desativado até configurar os prazos');
select is((select active from public.fulfillment_sla_rules where city_normalized = 'borebi'), true, 'Borebi permanece disponível para consulta administrativa');

-- Cenários da cotação. Os eventos são inseridos pelo papel de teste e revertidos no fim.
insert into auth.users (id, email)
values ('32000000-0000-4000-8000-000000000003', 'club-shipping-test@test.invalid');

insert into public.account_data_consents
  (user_id, purpose, granted, source, consent_text_version, event_key)
values
  ('32000000-0000-4000-8000-000000000003', 'aggregated_insights_sharing', true, 'signup',
   'luxuriosa-account-data-v2-2026-11', '42000000-0000-4000-8000-000000000001');

set local role anon;
set local request.jwt.claim.sub = '';

select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'fee')::numeric,
  15.00::numeric,
  'visitante recebe o frete público de Bauru'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'is_member_rate')::boolean,
  false,
  'visitante não recebe tarifa de membro'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '32000000-0000-4000-8000-000000000003';

select is(
  (public.get_club_membership_state()->>'profile_complete')::boolean,
  false,
  'o usuário de teste permanece sem perfil completo'
);
select is(
  (public.get_club_membership_state()->>'is_member')::boolean,
  true,
  'consentimento atual concede participação mesmo sem perfil completo'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'fee')::numeric,
  12.00::numeric,
  'membro sem perfil completo recebe o frete reduzido de Bauru'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'is_member_rate')::boolean,
  true,
  'cotação identifica corretamente a tarifa de membro'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', 'Tibiriçá', 'SP', 'express')->>'fee')::numeric,
  17.50::numeric,
  'membro recebe o valor diferenciado de Tibiriçá'
);

reset role;
insert into public.account_data_consents
  (user_id, purpose, granted, source, consent_text_version, event_key)
values
  ('32000000-0000-4000-8000-000000000003', 'aggregated_insights_sharing', false, 'account_settings',
   'luxuriosa-account-data-v2-2026-11', '42000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '32000000-0000-4000-8000-000000000003';

select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'fee')::numeric,
  15.00::numeric,
  'revogar o consentimento restaura o frete público'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'is_member_rate')::boolean,
  false,
  'consentimento revogado não mantém participação'
);

reset role;
insert into public.account_data_consents
  (user_id, purpose, granted, source, consent_text_version, event_key)
values
  ('32000000-0000-4000-8000-000000000003', 'aggregated_insights_sharing', true, 'account_settings',
   'luxuriosa-account-data-v1-2026-11', '42000000-0000-4000-8000-000000000003');

set local role authenticated;
set local request.jwt.claim.sub = '32000000-0000-4000-8000-000000000003';

select is(
  (public.get_club_membership_state()->>'is_member')::boolean,
  false,
  'consentimento de versão antiga não concede participação'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'fee')::numeric,
  15.00::numeric,
  'versão antiga mantém o frete público'
);
select is(
  (public.get_checkout_delivery_quote('Bauru', null, 'SP', 'express')->>'is_member_rate')::boolean,
  false,
  'versão antiga não ativa a tarifa de membro'
);
select ok(
  (public.get_checkout_delivery_quote('Marília', null, 'SP', 'express')->>'fee') is null,
  'localidade fora da cobertura não recebe tarifa inventada'
);
select is(
  (public.get_checkout_delivery_quote('Marília', null, 'SP', 'express')->>'requires_confirmation')::boolean,
  true,
  'localidade fora da cobertura exige confirmação pelo atendimento'
);

reset role;

select * from finish();
rollback;

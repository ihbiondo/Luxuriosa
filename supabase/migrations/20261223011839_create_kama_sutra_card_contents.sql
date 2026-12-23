create table public.digital_card_contents (
  card_id text primary key
    constraint digital_card_contents_card_id_check
    check (card_id ~ '^KS-[0-9]{3}$'),
  product_code text not null default 'kama-sutra-vol-01'
    references public.digital_products(code) on update cascade on delete restrict,
  content jsonb not null
    constraint digital_card_contents_content_object
    check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint digital_card_contents_product_code_check
    check (product_code = 'kama-sutra-vol-01')
);

alter table public.digital_card_contents enable row level security;

revoke all on table public.digital_card_contents from public, anon, authenticated;
grant select on table public.digital_card_contents to authenticated;

create policy "Entitled users read Kama Sutra card contents"
on public.digital_card_contents
for select
to authenticated
using (
  product_code = 'kama-sutra-vol-01'
  and (select public.has_digital_access(product_code))
);

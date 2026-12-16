-- life-finance · investimentos
-- Cadastro manual agora; na próxima etapa o Open Finance (Meu Pluggy) preenche
-- as linhas com source = 'openfinance' e external_id = id do investimento no Pluggy.
-- Valores em centavos.

create table public.investments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type text not null default 'outro'
    check (type in ('renda_fixa', 'tesouro', 'fundo', 'acao', 'fii', 'cripto', 'previdencia', 'outro')),
  institution text not null default '',
  -- Quanto foi aplicado (opcional) e quanto vale agora.
  invested bigint check (invested is null or invested >= 0),
  balance bigint not null check (balance >= 0),
  -- Data em que o valor atual foi conferido/atualizado.
  balance_date date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'openfinance')),
  external_id text,
  created_at timestamptz not null default now(),
  unique (owner_id, external_id)
);

create index investments_owner_idx on public.investments (owner_id);

alter table public.investments enable row level security;

grant select, insert, update, delete on table public.investments to authenticated;

create policy "dono: tudo" on public.investments
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

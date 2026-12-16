-- life-finance · Open Finance (Meu Pluggy)
-- As credenciais do Pluggy ficam numa tabela SEM permissão para anon/authenticated:
-- o app nunca as lê. Só a Edge Function "pluggy-sync" (service_role) acessa.

create table public.pluggy_connections (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  client_id text not null,
  client_secret text not null,
  item_ids text[] not null default '{}',
  last_sync_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.pluggy_connections enable row level security;
-- Nenhuma policy e nenhum grant para anon/authenticated: invisível pela API do app.
revoke all on table public.pluggy_connections from anon, authenticated;
grant select, insert, update, delete on table public.pluggy_connections to service_role;

-- Contas vindas do Pluggy guardam o id externo para não duplicar.
alter table public.accounts add column external_id text;
alter table public.accounts add constraint accounts_owner_external_key unique (owner_id, external_id);

-- Lançamentos podem vir do Open Finance (fit_id = 'pluggy:<id da transação>').
alter table public.transactions drop constraint transactions_source_check;
alter table public.transactions add constraint transactions_source_check
  check (source in ('manual', 'ofx', 'csv', 'openfinance'));
create index transactions_owner_fit_idx on public.transactions (owner_id, fit_id);

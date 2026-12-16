-- life-finance · esquema inicial
-- Cada usuário vê e edita só os próprios dados (owner_id = auth.uid()).
-- Valores monetários em centavos (bigint).

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  color text not null,
  created_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  initial_balance bigint not null default 0,
  bank_balance bigint,
  bank_balance_date date,
  created_at timestamptz not null default now()
);

create table public.recurrings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null check (type in ('receita', 'despesa')),
  amount bigint not null check (amount > 0),
  day smallint not null check (day between 1 and 31),
  account_id uuid not null references public.accounts (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('receita', 'despesa')),
  amount bigint not null check (amount > 0),
  date date not null,
  category_id uuid not null references public.categories (id),
  description text not null default '',
  account_id uuid not null references public.accounts (id) on delete cascade,
  source text not null default 'manual' check (source in ('manual', 'ofx', 'csv')),
  fit_id text,
  import_key text,
  recurring_id uuid references public.recurrings (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target bigint not null check (target > 0),
  deadline date,
  created_at timestamptz not null default now()
);

-- Aporte: dinheiro que sai de uma conta para uma meta (reduz o saldo da conta,
-- mas não é despesa nos relatórios).
create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  amount bigint not null check (amount > 0),
  date date not null,
  account_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Regras aprendidas: descrição normalizada contém `pattern` -> categoria.
create table public.category_rules (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pattern text not null,
  category_id uuid not null references public.categories (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (owner_id, pattern)
);

-- ---------------------------------------------------------------------------
-- Índices (owner_id é usado em toda consulta via RLS; FKs para cascatas)
-- ---------------------------------------------------------------------------

create index categories_owner_idx on public.categories (owner_id);
create index accounts_owner_idx on public.accounts (owner_id);
create index recurrings_owner_idx on public.recurrings (owner_id);
create index recurrings_account_idx on public.recurrings (account_id);
create index recurrings_category_idx on public.recurrings (category_id);
create index transactions_owner_date_idx on public.transactions (owner_id, date);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_recurring_idx on public.transactions (recurring_id);
create index goals_owner_idx on public.goals (owner_id);
create index contributions_owner_idx on public.contributions (owner_id);
create index contributions_goal_idx on public.contributions (goal_id);
create index contributions_account_idx on public.contributions (account_id);
create index category_rules_category_idx on public.category_rules (category_id);

-- ---------------------------------------------------------------------------
-- Acesso: só usuários logados, e cada um só nas próprias linhas.
-- (Novas tabelas não são expostas à Data API por padrão: grants explícitos.)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.accounts enable row level security;
alter table public.recurrings enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;
alter table public.contributions enable row level security;
alter table public.category_rules enable row level security;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table
  public.categories,
  public.accounts,
  public.recurrings,
  public.transactions,
  public.goals,
  public.contributions,
  public.category_rules
to authenticated;

create policy "perfil: ler o próprio" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "perfil: editar o próprio" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

do $$
declare
  t text;
begin
  foreach t in array array['categories', 'accounts', 'recurrings', 'transactions', 'goals', 'contributions', 'category_rules']
  loop
    execute format(
      'create policy "dono: tudo" on public.%I for all to authenticated
         using ((select auth.uid()) = owner_id)
         with check ((select auth.uid()) = owner_id)',
      t
    );
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Novo usuário: cria o perfil e as categorias padrão.
-- Fica num schema não exposto; security definer porque roda a partir do Auth.
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, initcap(split_part(coalesce(new.email, 'usuário'), '@', 1)));

  insert into public.categories (owner_id, name, color)
  select new.id, c.name, c.color
  from (values
    ('Moradia', '#ff7a2f'),
    ('Mercado', '#ffc36b'),
    ('Alimentação', '#e0461c'),
    ('Transporte', '#6b4bd6'),
    ('Contas da casa', '#b3201a'),
    ('Assinaturas', '#ffd9a0'),
    ('Saúde', '#9b7bf0'),
    ('Lazer', '#ff9e5e'),
    ('Salário', '#7fc79a'),
    ('Freelance', '#a8dcb9'),
    ('Outros', '#8a857c')
  ) as c (name, color);

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

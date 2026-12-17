-- life-finance · extrato → investimentos
-- 1. Novo tipo de investimento: "Ativos internacionais" (moeda estrangeira, BDR, contas globais).
-- 2. Lançamento ligado a um investimento: aplicação (despesa) fica fora das saídas e do saldo do mês;
--    resgate (receita) conta como entrada normal.

alter table public.investments drop constraint if exists investments_type_check;
alter table public.investments add constraint investments_type_check
  check (type in ('renda_fixa', 'tesouro', 'fundo', 'acao', 'fii', 'cripto', 'previdencia', 'internacional', 'outro'));

alter table public.transactions
  add column if not exists investment_id uuid references public.investments (id) on delete set null;

create index if not exists transactions_investment_idx on public.transactions (investment_id);

-- Mesma regra das outras ligações: só pode apontar para um investimento do próprio dono
-- (a subconsulta passa pelo RLS de investments, que só mostra as linhas do usuário).
drop policy "dono: tudo" on public.transactions;
create policy "dono: tudo" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.accounts a where a.id = account_id)
    and exists (select 1 from public.categories c where c.id = category_id)
    and (recurring_id is null or exists (select 1 from public.recurrings r where r.id = recurring_id))
    and (investment_id is null or exists (select 1 from public.investments i where i.id = investment_id))
  );

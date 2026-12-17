-- life-finance · orçamento por categoria
-- Limite de gastos por mês (centavos); vazio = sem limite. As categorias já são de cada usuário.

alter table public.categories
  add column budget bigint check (budget is null or budget > 0);

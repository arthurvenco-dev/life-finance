-- life-finance · LIMPEZA DOS DADOS FINANCEIROS (permanente, não dá para desfazer)
-- Rode no SQL Editor do Supabase só quando quiser começar do zero.
--
-- Apaga, das DUAS contas: lançamentos, recorrentes, metas, aportes, investimentos,
-- regras aprendidas de categoria e contas bancárias.
-- Mantém: os logins (auth), os perfis, as categorias e a conexão do Open Finance.
--
-- Está numa transação: se algo falhar, nada é apagado.

begin;

delete from public.transactions;   -- antes de contas, recorrentes e investimentos (referências)
delete from public.contributions;  -- antes de metas e contas
delete from public.recurrings;
delete from public.goals;
delete from public.investments;
delete from public.category_rules;
delete from public.accounts;

commit;

-- Conferência: tudo deve voltar 0.
select
  (select count(*) from public.transactions)   as lancamentos,
  (select count(*) from public.recurrings)     as recorrentes,
  (select count(*) from public.goals)          as metas,
  (select count(*) from public.contributions)  as aportes,
  (select count(*) from public.investments)    as investimentos,
  (select count(*) from public.category_rules) as regras,
  (select count(*) from public.accounts)       as contas;

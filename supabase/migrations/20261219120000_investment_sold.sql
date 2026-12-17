-- life-finance · ativos vendidos na aba Investimentos
-- Um investimento vendido/resgatado por inteiro guarda a data e o valor da venda (centavos).
-- O custo continua em "invested"; o lucro ou prejuízo é sold_value − invested.

alter table public.investments
  add column sold_date date,
  add column sold_value bigint check (sold_value is null or sold_value >= 0);

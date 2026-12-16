-- life-finance · checklist de segurança
-- 1) Cada linha só pode apontar para contas, categorias, metas e recorrentes do próprio usuário.
-- 2) O Client Secret do Pluggy sai da tabela e vai para o Supabase Vault (criptografado).

-- ---------------------------------------------------------------------------
-- 1) Referências do próprio usuário
-- A chave estrangeira sozinha não olha o dono: sem isto, alguém poderia gravar um
-- lançamento apontando para a conta de outra pessoa. As subconsultas abaixo rodam
-- com o RLS de quem está gravando, então só enxergam as linhas dele.
-- ---------------------------------------------------------------------------

drop policy "dono: tudo" on public.transactions;
create policy "dono: tudo" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.accounts a where a.id = account_id)
    and exists (select 1 from public.categories c where c.id = category_id)
    and (recurring_id is null or exists (select 1 from public.recurrings r where r.id = recurring_id))
  );

drop policy "dono: tudo" on public.recurrings;
create policy "dono: tudo" on public.recurrings
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.accounts a where a.id = account_id)
    and exists (select 1 from public.categories c where c.id = category_id)
  );

drop policy "dono: tudo" on public.contributions;
create policy "dono: tudo" on public.contributions
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.goals g where g.id = goal_id)
    and exists (select 1 from public.accounts a where a.id = account_id)
  );

drop policy "dono: tudo" on public.category_rules;
create policy "dono: tudo" on public.category_rules
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and exists (select 1 from public.categories c where c.id = category_id)
  );

-- ---------------------------------------------------------------------------
-- 2) Client Secret do Pluggy no Vault
-- A tabela guarda só o id do segredo. Ler e gravar o segredo é feito por duas
-- funções que só o servidor (service_role, usado pela Edge Function) pode chamar.
-- ---------------------------------------------------------------------------

alter table public.pluggy_connections add column client_secret_id uuid;

-- Move os segredos que já existirem para o Vault.
do $$
declare
  r record;
begin
  for r in select owner_id, client_secret from public.pluggy_connections where client_secret is not null loop
    update public.pluggy_connections
      set client_secret_id = vault.create_secret(r.client_secret, 'pluggy_secret_' || r.owner_id::text, 'Client Secret do Pluggy')
      where owner_id = r.owner_id;
  end loop;
end
$$;

alter table public.pluggy_connections drop column client_secret;

create function public.pluggy_set_secret(p_owner uuid, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select client_secret_id into v_id from public.pluggy_connections where owner_id = p_owner;
  if not found then
    raise exception 'Conexão não encontrada';
  end if;
  if v_id is null then
    v_id := vault.create_secret(p_secret, 'pluggy_secret_' || p_owner::text, 'Client Secret do Pluggy');
    update public.pluggy_connections set client_secret_id = v_id where owner_id = p_owner;
  else
    perform vault.update_secret(v_id, p_secret);
  end if;
end;
$$;

create function public.pluggy_get_secret(p_owner uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select s.decrypted_secret
  from public.pluggy_connections c
  join vault.decrypted_secrets s on s.id = c.client_secret_id
  where c.owner_id = p_owner;
$$;

create function public.pluggy_delete_secret(p_owner uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from vault.secrets
  where id = (select client_secret_id from public.pluggy_connections where owner_id = p_owner);
$$;

-- Só o servidor chama: nada para public, anon ou authenticated.
revoke all on function public.pluggy_set_secret(uuid, text) from public, anon, authenticated;
revoke all on function public.pluggy_get_secret(uuid) from public, anon, authenticated;
revoke all on function public.pluggy_delete_secret(uuid) from public, anon, authenticated;
grant execute on function public.pluggy_set_secret(uuid, text) to service_role;
grant execute on function public.pluggy_get_secret(uuid) to service_role;
grant execute on function public.pluggy_delete_secret(uuid) to service_role;

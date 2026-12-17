# Configurar o Supabase (fase 2)

Siga na ordem. A ordem importa: as tabelas precisam existir **antes** de criar os usuários,
porque é na criação do usuário que o banco gera o perfil e as categorias padrão.

## 1. Criar o projeto
1. Crie uma conta em <https://supabase.com> e clique em **New project**.
2. Escolha um nome (ex.: `life-finance`), uma senha forte para o banco (guarde num gerenciador de senhas) e a região **South America (São Paulo)**.

## 2. Criar as tabelas
1. No painel do projeto, abra **SQL Editor → New query**.
2. Cole todo o conteúdo de [`supabase/migrations/20261216120000_init.sql`](supabase/migrations/20261216120000_init.sql) e clique em **Run**.
3. Deve aparecer "Success. No rows returned".

## 3. Fechar o cadastro público
1. **Authentication → Sign In / Providers**.
2. Desative **Allow new users to sign up** e salve.

Assim só as contas que vocês criarem no painel conseguem entrar.

## 4. Criar os 2 logins
1. **Authentication → Users → Add user → Create new user**.
2. Crie o seu (e-mail + senha) e marque **Auto Confirm User**.
3. Repita para a Mylena.

> As senhas são digitadas por vocês, direto no painel. Não precisam passar por mim.

## 5. Ajustar os nomes exibidos
O banco cria o nome a partir do e-mail (ex.: `arthurvenco` → "Arthurvenco"). Para trocar:
1. **Table Editor → profiles**.
2. Edite `display_name` para **Arthur** e **Mylena**.

## 6. Ligar o app ao projeto
1. **Project Settings → API Keys**: copie a **Project URL** e a chave **Publishable** (`sb_publishable_...`).
   Nunca use a chave **secret** no app.
2. Na raiz do projeto, copie `.env.example` para `.env.local` e preencha:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. Reinicie o `npm run dev`.

O `.env.local` já está no `.gitignore`, então não vai para o GitHub.

## 7. Atualizações do banco
Quando um arquivo novo aparecer em `supabase/migrations/`, rode-o no **SQL Editor**, em ordem de nome:
- `20261216130000_investments.sql`: tabela da tela de Investimentos.
- `20261216140000_open_finance.sql`: Open Finance (veja [OPEN-FINANCE.md](OPEN-FINANCE.md)).
- `20261217120000_security.sql`: checklist de segurança (veja [SEGURANCA.md](SEGURANCA.md)).
- `20261218120000_investment_link.sql`: extrato → investimentos (tipo "Ativos internacionais" e ligação do lançamento ao investimento).
- `20261219120000_investment_sold.sql`: ativos vendidos na aba Investimentos (data e valor da venda).
- `20261220120000_category_budget.sql`: limite mensal de gastos por categoria (orçamento).

## Observações
- O plano gratuito pausa o projeto depois de ~7 dias sem uso; basta reativar no painel.
  (O backup semanal via GitHub Actions, previsto na especificação, também resolve isso.)
- Não há recuperação de senha no app: se esquecer, defina uma senha nova pelo painel,
  em **Authentication → Users**, abrindo o usuário.

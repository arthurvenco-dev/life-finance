# Segurança · checklist

Situação de cada item e o que falta fazer no painel do Supabase.

| Item | Situação |
|---|---|
| Chaves secretas só no servidor | ✅ O app usa só a chave **publishable**. O Client Secret do Pluggy fica no **Supabase Vault** (criptografado) e só a Edge Function lê. `.env.local` fora do Git. |
| Regras de acesso (RLS) em todas as tabelas | ✅ As 10 tabelas têm RLS. Cada usuário só lê e grava as próprias linhas; `pluggy_connections` não é acessível pelo app. |
| Cada rota confere se os dados são do usuário logado | ✅ Banco: RLS em toda leitura/gravação, e agora também confere que conta, categoria, meta e recorrente referenciadas são do próprio usuário. Edge Function: valida o token do login e filtra tudo pelo dono. Telas: só abrem com sessão. |
| Tipos de arquivo específicos na análise de dados | ✅ Importação aceita só **.ofx** e **.csv**, até **5 MB** e **5.000 linhas**, confere o conteúdo (binário é recusado; .ofx precisa ter cabeçalho OFX). |
| Login limitado a 5 tentativas por minuto | ✅ no app (por aparelho) + ⚠️ falta configurar o limite do servidor (passo 3). |

## O que fazer no Supabase (nesta ordem)

### 1. Rodar o SQL de segurança
**SQL Editor → New query**, cole
[`supabase/migrations/20261217120000_security.sql`](supabase/migrations/20261217120000_security.sql) e clique em **Run**.

Se der erro falando de `vault`, ative a extensão em **Database → Extensions → supabase_vault** e rode de novo.

### 2. Atualizar a função do Open Finance
**Edge Functions → pluggy-sync → Code**: substitua pelo conteúdo atual de
[`supabase/functions/pluggy-sync/index.ts`](supabase/functions/pluggy-sync/index.ts) e clique em **Deploy**.
(Se a função ainda não foi publicada, siga o [OPEN-FINANCE.md](OPEN-FINANCE.md).)

Faça logo depois do passo 1: a versão antiga lia o segredo da tabela, que não existe mais.

### 3. Limite de login no servidor
**Authentication → Rate Limits** → **Rate limit for sign ups and sign ins**: coloque **25** (o Supabase conta a cada 5 minutos por IP, então 25 ≈ 5 por minuto) e salve.

O limite do app sozinho pode ser contornado por quem chamar a API direto; este é o que vale de verdade.

### 4. Conferir com o Security Advisor
**Advisors → Security Advisor → Rerun**. O esperado é nenhum alerta de RLS desligado ou tabela exposta.

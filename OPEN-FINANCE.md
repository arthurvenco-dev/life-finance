# Open Finance (Meu Pluggy)

Puxa contas, lançamentos e investimentos do banco para o app, de graça, pelo plano pessoal
do Meu Pluggy. Cada pessoa usa a **própria** conta no Pluggy, com bancos do **próprio CPF**
(é regra do plano gratuito), e precisa ser maior de idade.

Quem não configurar continua usando o app normalmente (lançamento manual e importação de extrato).

## Parte 1: uma vez só, no Supabase (Arthur)

### 1. Rodar o SQL
**SQL Editor → New query**, cole o conteúdo de
[`supabase/migrations/20261216140000_open_finance.sql`](supabase/migrations/20261216140000_open_finance.sql) e clique em **Run**.

### 2. Publicar a função no servidor
1. No painel do Supabase, abra **Edge Functions → Deploy a new function → Via Editor**.
2. Nome da função: **`pluggy-sync`** (exatamente assim).
3. Apague o código de exemplo, cole todo o conteúdo de
   [`supabase/functions/pluggy-sync/index.ts`](supabase/functions/pluggy-sync/index.ts) e clique em **Deploy**.

Não precisa configurar nenhuma chave: a função usa as variáveis que o Supabase já fornece.

> Se, ao usar, aparecer erro de "Invalid JWT", abra a função em **Edge Functions → pluggy-sync → Details**
> e desligue **Verify JWT / Enforce JWT verification**. A própria função confere quem está logado.

## Parte 2: cada pessoa (Mylena)

### 3. Conectar os bancos no Meu Pluggy
1. Crie a conta em <https://meu.pluggy.ai>.
2. Clique em **Conectar Minha Conta**, escolha o banco e autorize no app do banco.
3. Volte para o Meu Pluggy e confira se a conta aparece na lista. Repita para cada banco (até 5).

### 4. Criar a aplicação no Pluggy
1. Crie a conta em <https://dashboard.pluggy.ai>, de preferência com o mesmo e-mail.
2. Crie **uma aplicação** (qualquer nome, ex.: `life-finance`).
3. Nos conectores da aplicação, use o **MeuPluggy**. Não escolha o banco nem Sandbox/Pluggy Bank.
   Conecte o MeuPluggy entrando com a conta do passo 3.
4. Anote:
   - **Client ID** e **Client Secret** (aba **Aplicação**);
   - o **Item ID** da conexão MeuPluggy (aparece na lista de conexões/itens do dashboard).

⚠️ O Client Secret dá acesso aos dados bancários: não mande por chat, e-mail nem cole em arquivos.
Ele vence a cada **180 dias**; quando vencer, gere outro e atualize no app.

### 5. Ligar no app
1. Entre no app com o seu login.
2. Clique no seu nome no rodapé (`| MYLENA |`) → **Open Finance**.
3. Cole o Client ID, o Client Secret e o(s) Item ID(s) e clique em **Salvar**.
   O servidor confere tudo no Pluggy antes de guardar.
4. Clique em **Sincronizar**.

## Como a sincronização funciona
- **Contas**: cada conta/cartão do banco vira uma conta no app (cartões com "(cartão)" no nome).
  O saldo inicial é ajustado para o saldo do app bater com o do banco.
- **Lançamentos**: na primeira vez, os últimos 90 dias; depois, desde a última sincronização.
  Nunca duplicam, aparecem com o selo **OPEN FINANCE** e já entram categorizados pelas regras que o app aprendeu.
  Lançamentos pendentes no banco só entram quando forem confirmados.
- **Investimentos**: aparecem na tela de Investimentos com o selo **Open Finance** e o valor é atualizado a cada sincronização.
- O Pluggy atualiza os dados do banco uma vez por dia; sincronizar várias vezes no mesmo dia não traz nada novo.
- **Remover** apaga só as credenciais; o que já foi importado continua no app.

Cuidado para não lançar à mão o que vai vir do Open Finance, senão aparece duas vezes.

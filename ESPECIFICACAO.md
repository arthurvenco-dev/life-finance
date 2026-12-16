# Gerenciador financeiro do casal — Especificação (MVP)

Decisões fechadas em 16/12/2026.

## Fase 1 — Frontend e funcionalidades

### Plataforma e usuários
- PWA responsivo, mobile-first, instalável na tela inicial.
- Somente **2 logins**: Arthur e Mylena. Tela de entrada é um formulário de e-mail + senha; só essas duas contas entram (cadastro público desativado, contas criadas no painel do Supabase). Sem recuperação de senha no MVP.
- **Sem compartilhamento por enquanto** (decidido em 16/12/2026): cada usuário vê e edita só os próprios dados. A visão Casal, o seletor Eu/Casal e as metas do casal foram retirados. Podem voltar numa versão futura.
- Sem divisão de gastos nem acerto de contas.

### Lançamentos
- Dois tipos: **receita** e **despesa** (sem tipo transferência).
- Campos: valor, data, categoria, descrição, conta, dono.
- Entrada manual rápida por botão "+" flutuante.
- Importação de extrato **OFX + CSV** (CSV com mapeamento de colunas), com tela de revisão.

### Categorias
- Cada usuário tem a própria lista, começando com as categorias padrão.

### Contas
- Somente contas individuais (sem conta conjunta).
- Saldo = saldo inicial + receitas − despesas. Se o OFX trouxer saldo do banco, mostrar a diferença para ajuste.

### Metas
- Somente metas pessoais (metas do casal retiradas junto com o compartilhamento).
- Progresso por **aportes registrados** ("guardei R$ 300 na meta Viagem", saindo de uma conta).
- O aporte **diminui o saldo da conta** de onde saiu, mas não conta como despesa nos relatórios.

### Recorrentes (checklist mensal)
- Cada recorrente (ex.: Aluguel R$ 1.500, dia 5) vira um item do checklist do mês.
- O item fica pendente até aparecer o lançamento correspondente (importado ou manual).
- Correspondência por sugestão + confirmação: mesma conta, valor com tolerância (~10%), data perto do vencimento, descrição semelhante. Também é possível vincular manualmente.

### Abas
1. **Início** — tela do buraco negro (ver Visual) + cartões de resumo.
2. **Lançamentos** — lista, filtros e importação de extrato.
3. **Relatórios** — gastos por categoria e evolução mensal.
4. **Metas** — progresso e aportes.
5. **Investimentos** — aplicações com valor atual, aplicado, rendimento e divisão por tipo; cadastro manual agora, Open Finance (Meu Pluggy) na próxima etapa.
6. **Contas** — saldos por conta e checklist de recorrentes.

Não há barra de abas inferior: a navegação é feita pelos raios do Início (ver abaixo).

### Visual
Nome provisório: **life-finance**.

**Estética** (combinação das duas referências)
- Fundo preto com moldura de linhas finas (margens verticais e divisórias horizontais).
- Rótulos de HUD monoespaçados, maiúsculos, com letras espaçadas e entre barras: `| 02 / 05 |`, `| LANÇAMENTOS |` (indicam a aba atual).
- Paleta de fogo (da imagem de referência do buraco negro): laranja como destaque principal; raios em degradê branco → amarelo → laranja → vermelho; barras de progresso vermelho → laranja → amarelo; toque de roxo em detalhes.
- Cartões de vidro fosco semitransparentes.

**Início**
- Buraco negro ao centro, grande: imagem de referência (image.png) girando em torno do próprio eixo, no plano do disco (desinclina → gira → reinclina, só CSS; para com prefers-reduced-motion). Pode ser trocada por vídeo depois.
- Raios desenhados por código saindo do buraco negro; cada raio é uma aba.
- Seletor giratório ("ponteiro de relógio"): arrastar no celular; roda do mouse ou arrastar no desktop. Tocar/clicar num raio abre a aba.
- Celular (retrato): buraco negro no alto, raios em leque para baixo, cartões fixos abaixo (resumo do mês, recorrentes, metas).
- Desktop: cartões à esquerda, buraco negro ao centro, raios em leque para a direita com os nomes em arco.

**Abas e transições**
- Ao tocar num raio, ele brilha e se estende até a borda; o vídeo escurece e desfoca; a aba aparece em fade. Voltar faz o inverso.
- Nas abas, o vídeo segue ao fundo, escurecido e desfocado.
- Botão "+" flutuante de lançamento rápido em todas as telas.
- Respeitar `prefers-reduced-motion` (sem giro animado nem transições longas).

**Preparado para mudanças radicais**
- Cores, fontes, espaçamentos e brilhos em design tokens centralizados.
- Raios/abas definidos num único arquivo de configuração (nome, rota, ícone, ordem).
- Vídeo de fundo trocável por configuração.

Moeda BRL e idioma pt-BR fixos (`R$ 1.234,56`).

### Pendências
- Confirmar a origem e a licença da imagem do buraco negro (repositório público).
- Pasta do projeto criado com Vite.

## Fase 2 — Backend e arquitetura

| Área | Decisão |
|---|---|
| Linguagem | TypeScript de ponta a ponta |
| Frontend | React + Vite, Tailwind, shadcn/ui, vite-plugin-pwa |
| Backend | Supabase (Postgres, Auth, Row Level Security, Edge Functions) |
| Login | E-mail + senha, cadastro público desativado (só as duas contas) |
| Hospedagem | Vercel (plano gratuito) |
| Offline | App abre offline (cache), mas lançar exige internet |
| IA | Integração com Claude pronta, **desligada** por padrão (custo zero) |
| Backup | GitHub Action semanal: dump do banco para repositório **privado** |

### Importação
- Deduplicação: ignora linhas já importadas (FITID do OFX; data + valor + descrição no CSV).
- Marca "possível duplicado" quando bate com lançamento manual; o usuário decide na revisão.
- Categorização: regras aprendidas com as correções do usuário (ex.: "IFOOD" → Alimentação). Se uma chave da API do Claude for configurada, a categorização por IA passa a ser usada, chamada por Edge Function (chave nunca no navegador; só descrição e valor são enviados).
- Sugestão de vínculo com itens do checklist de recorrentes.

### Repositórios e segredos
- Código em repositório **público** no GitHub (portfólio).
- Backups em repositório **privado** separado — dados financeiros nunca no repositório público.
- Chaves (Supabase, API do Claude) apenas em secrets do GitHub/Vercel e variáveis de ambiente.
- O GitHub Action de backup também evita a pausa do projeto Supabase gratuito por inatividade.
- Botão "Exportar CSV" no app.

## Fora do MVP (v2)
- (Feito) Open Finance via Meu Pluggy: Edge Function pluggy-sync, configurada por usuário (só a Mylena por enquanto; Arthur é menor de idade). Veja OPEN-FINANCE.md.
- Orçamento por categoria.
- Cartão de crédito / fatura.
- Parcelamentos.
- Lançamentos offline com sincronização.

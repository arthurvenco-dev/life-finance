# life-finance

Gerenciador financeiro do casal: PWA mobile-first em React + Vite, Tailwind v4 e shadcn/ui (Base UI).
Especificação em [`ESPECIFICACAO.md`](./ESPECIFICACAO.md); layout aprovado em [`mockup/`](./mockup).

## Rodar

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # gera dist/ com service worker (PWA)
npm run lint
```

## Fase 1 (atual)

Frontend completo com dados **locais** (localStorage, com demonstração pré-carregada).
O login é uma escolha de perfil; e-mail/senha e o banco chegam com o Supabase na fase 2.
Para recomeçar a demonstração: clique no seu nome no HUD → *Restaurar demonstração*.

## Onde mexer

| O quê | Arquivo |
|---|---|
| Cores, fontes, espaçamentos, brilhos, tempos de animação | `src/styles/tokens.css` |
| Raios/abas (nome, rota, ícone, ordem) | `src/config/tabs.ts` |
| Imagem ou vídeo de fundo e geometria do giro | `src/config/background.ts` |
| Nomes dos dois usuários | `src/config/users.ts` |
| Dados (troca por Supabase na fase 2) | `src/data/store.ts` e `src/data/actions.ts` |
| Regras de saldo, checklist e correspondência de recorrentes | `src/lib/finance.ts` |
| Importação OFX/CSV e deduplicação | `src/lib/importers/` |

Para regenerar a imagem do buraco negro e os ícones do PWA a partir de `image.png`:

```bash
node scripts/gerar-imagens.mjs image.png public
```




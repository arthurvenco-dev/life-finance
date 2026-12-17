import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { useQuickEntry } from '@/components/forms/quick-entry-context'
import { Button } from '@/components/ui/button'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { mine, monthTransactions, summarize } from '@/lib/finance'
import { formatBRL, monthLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Dashboard } from './dashboard'

/**
 * Início dos temas com `home: 'panel'` (Vidro): o saldo do mês em destaque, um botão grande de
 * lançamento e, rolando, o painel completo (indicadores, orçamento, recorrentes e metas).
 */
export function PanelHome() {
  const db = useDB()
  const { me, month } = useMe()
  const openEntry = useQuickEntry()
  const summary = useMemo(() => summarize(monthTransactions(mine(db.transactions, me), month)), [db.transactions, me, month])
  const negative = summary.balance < 0

  return (
    <main className="lf-page relative z-10 min-h-svh pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pt-14 lg:pb-16">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 lg:px-10">
        <section aria-labelledby="saldo-titulo" className="flex flex-col items-center gap-5 pt-12 pb-2 text-center lg:pt-20">
          <h1 id="saldo-titulo" className="hud text-[11px]">
            Saldo de {monthLabel(month).toLowerCase()}
          </h1>
          <p className={cn('figure text-6xl leading-none sm:text-7xl lg:text-8xl', negative && 'text-neg')}>
            {negative ? '− ' : ''}
            {formatBRL(Math.abs(summary.balance))}
          </p>
          <p className="flex gap-4 text-sm tabular-nums text-muted-foreground">
            <span>
              entrou <span className="font-semibold text-pos">{formatBRL(summary.income)}</span>
            </span>
            <span>
              saiu <span className="font-semibold text-neg">{formatBRL(summary.expense)}</span>
            </span>
          </p>
          <Button size="lg" onClick={() => openEntry()} className="mt-2 h-12 rounded-full px-7 text-base shadow-(--lf-glow-fab)">
            <Plus data-icon="inline-start" />
            Novo lançamento
          </Button>
        </section>

        <section aria-label="Painel do mês">
          <Dashboard />
        </section>
      </div>
    </main>
  )
}

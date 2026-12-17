import { useMemo, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Check, PiggyBank, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { goalProgress, mine, monthTransactions, recurringChecklist, summarize } from '@/lib/finance'
import { dayMonth, formatBRL, percent } from '@/lib/format'
import { cn } from '@/lib/utils'


/**
 * Painel: indicadores do mês e o que precisa de atenção (recorrentes e metas).
 * `column`: versão estreita (gaveta do menu no computador). O gráfico de entradas e saídas fica em Relatórios.
 */
export function Dashboard({ column = false }: { column?: boolean }) {
  const db = useDB()
  const { me, month } = useMe()
  const txs = useMemo(() => mine(db.transactions, me), [db.transactions, me])
  const summary = useMemo(() => summarize(monthTransactions(txs, month)), [txs, month])
  // ano do mês escolhido (de janeiro a dezembro)
  const year = month.slice(0, 4)
  const yearSummary = useMemo(() => summarize(txs.filter((t) => t.date.startsWith(year))), [txs, year])
  const lastYear = useMemo(() => summarize(txs.filter((t) => t.date.startsWith(String(Number(year) - 1)))), [txs, year])

  // vendidos ficam fora: o painel mostra o que ainda está aplicado
  const investments = useMemo(() => mine(db.investments, me).filter((i) => !i.soldDate), [db.investments, me])
  const invested = investments.reduce((s, i) => s + i.balance, 0)
  const withCost = investments.filter((i) => i.invested !== undefined)
  const gain = withCost.reduce((s, i) => s + i.balance - (i.invested ?? 0), 0)


  const checklist = useMemo(() => recurringChecklist(db, month, me), [db, month, me])
  const pending = checklist.filter((c) => !c.paidBy)
  const goals = useMemo(
    () =>
      mine(db.goals, me).map((g) => ({
        goal: g,
        pct: percent(goalProgress(g, db).saved, g.target),
      })),
    [db, me],
  )

  return (
    <div className={cn('flex flex-col', column ? 'gap-3' : 'gap-6')}>
      <section aria-label="Indicadores" className={cn('grid grid-cols-2', column ? 'gap-2.5' : 'gap-3 lg:grid-cols-4 lg:gap-4')}>
        <Kpi
          column={column}
          icon={ArrowUpRight}
          label={`Entradas em ${year}`}
          value={yearSummary.income}
          tone="pos"
          note={yearDelta(yearSummary.income, lastYear.income)}
        />
        <Kpi
          column={column}
          icon={ArrowDownRight}
          label={`Saídas em ${year}`}
          value={yearSummary.expense}
          tone="neg"
          note={yearDelta(yearSummary.expense, lastYear.expense)}
        />
        <Kpi
          column={column}
          icon={PiggyBank}
          label="Investimentos"
          value={invested}
          note={
            withCost.length
              ? `${gain >= 0 ? '+' : '−'} ${formatBRL(Math.abs(gain))} de rendimento`
              : `${investments.length} ${investments.length === 1 ? 'aplicação' : 'aplicações'}`
          }
        />
        <Kpi column={column} icon={Wallet} label="Saldo do mês" value={summary.balance} tone={summary.balance >= 0 ? 'pos' : 'neg'}>
          <dl className="flex flex-col gap-0.5 text-[11px] tabular-nums">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Entradas</dt>
              <dd className="text-pos">{formatBRL(summary.income)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Saídas</dt>
              <dd className="text-neg">− {formatBRL(summary.expense)}</dd>
            </div>
          </dl>
        </Kpi>
      </section>


      <div className={cn('grid', column ? 'gap-3' : 'gap-4 lg:grid-cols-2')}>
        <Card>
          <CardHeader>
            <CardTitle>Recorrentes</CardTitle>
            <CardDescription>{checklist.length ? `${checklist.length - pending.length} de ${checklist.length} pagos` : 'Contas fixas do mês'}</CardDescription>
            <CardAction>
              <Link to="/recorrentes" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                Ver todos
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {checklist.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum recorrente cadastrado.</p>
            ) : pending.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-pos">
                <Check className="size-4" /> Tudo pago neste mês.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {pending.slice(0, column ? 3 : 5).map((c) => (
                  <li key={c.recurring.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate">{c.recurring.name}</span>
                    <span className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className="font-mono text-xs text-muted-foreground">{dayMonth(c.due)}</span>
                      <span className={c.recurring.type === 'receita' ? 'text-pos' : 'text-neg'}>{formatBRL(c.recurring.amount)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Metas</CardTitle>
            <CardDescription>{goals.length ? `${goals.length} ${goals.length === 1 ? 'ativa' : 'ativas'}` : 'Objetivos de economia'}</CardDescription>
            <CardAction>
              <Link to="/metas" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                Ver todas
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {goals.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma meta ainda.</p>
            ) : (
              goals.slice(0, column ? 2 : 4).map(({ goal, pct }) => (
                <div key={goal.id} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate">{goal.name}</span>
                    <span className="font-mono text-xs text-signal">{pct}%</span>
                  </div>
                  <Progress value={pct} aria-label={`${goal.name}: ${pct}%`} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  note,
  tone,
  column,
  children,
}: {
  column?: boolean
  children?: ReactNode
  icon: typeof Wallet
  label: string
  value: number
  note?: string
  tone?: 'pos' | 'neg'
}) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          {label}
          <Icon className="size-4" />
        </div>
        <div className={cn('figure leading-none', column ? 'text-xl' : 'text-2xl lg:text-3xl', tone === 'pos' && 'text-pos', tone === 'neg' && 'text-neg')}>
          {formatBRL(value)}
        </div>
        {note ? <div className="truncate text-[11px] text-muted-foreground">{note}</div> : null}
        {children}
      </CardContent>
    </Card>
  )
}

/** Variação contra o ano anterior. */
function yearDelta(now: number, before: number) {
  if (before === 0) return now === 0 ? 'sem movimento' : 'de janeiro a dezembro'
  const p = Math.round(((now - before) / Math.abs(before)) * 100)
  return `${p >= 0 ? '+' : '−'}${Math.abs(p)}% vs. ano anterior`
}

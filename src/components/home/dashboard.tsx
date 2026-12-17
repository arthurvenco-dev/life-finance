import { useMemo, type ReactNode } from 'react'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Check, PiggyBank, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { bankMismatches, budgetStatus, goalProgress, mine, monthTransactions, recurringChecklist, summarize } from '@/lib/finance'
import { currentMonth, dayMonth, formatBRL, percent } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Painel: indicadores do mês e o que precisa de atenção (recorrentes e metas).
 * `column`: versão estreita (gaveta do menu no computador). O gráfico de entradas e saídas fica em Relatórios.
 */
export function Dashboard({ column = false }: { column?: boolean }) {
  const db = useDB()
  const { me, month } = useMe()
  const txs = useMemo(() => mine(db.transactions, me), [db.transactions, me])
  const monthTxs = useMemo(() => monthTransactions(txs, month), [txs, month])
  const summary = useMemo(() => summarize(monthTxs), [monthTxs])
  const budgets = useMemo(() => budgetStatus(db, monthTxs), [db, monthTxs])
  const mismatches = useMemo(() => bankMismatches(mine(db.accounts, me), db), [db, me])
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
  // saldo previsto: o que ainda falta entrar ou sair pelos recorrentes (sem lançamento parecido no mês)
  const toCome = checklist.filter((c) => !c.paidBy && !c.suggestion)
  const projected = summary.balance + toCome.reduce((s, c) => s + (c.recurring.type === 'receita' ? c.recurring.amount : -c.recurring.amount), 0)
  const showProjection = month >= currentMonth() && toCome.length > 0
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
            {showProjection ? (
              <div className="mt-0.5 flex justify-between gap-2 border-t border-line pt-1" title={`Inclui ${toCome.length} recorrente(s) que ainda faltam`}>
                <dt className="text-muted-foreground">Previsto no fim</dt>
                <dd className={projected >= 0 ? 'text-pos' : 'text-neg'}>
                  {projected < 0 ? '− ' : ''}
                  {formatBRL(Math.abs(projected))}
                </dd>
              </div>
            ) : null}
          </dl>
        </Kpi>
      </section>

      {mismatches.length ? (
        <Link
          to="/contas"
          className="flex items-start gap-3 rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm transition-colors hover:bg-signal/15"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-signal" />
          <span className="flex flex-col gap-0.5">
            {mismatches.map(({ account, bank, diff }) => (
              <span key={account.id}>
                {account.name}: o app tem <span className="tabular-nums text-signal">{formatBRL(Math.abs(diff))}</span> {diff < 0 ? 'a mais' : 'a menos'} que o
                banco em {dayMonth(bank.date)}
              </span>
            ))}
            <span className="text-xs text-muted-foreground">Falta lançar algo ou há lançamento a mais. Toque para conferir.</span>
          </span>
        </Link>
      ) : null}

      <div className={cn('grid', column ? 'gap-3' : 'gap-4 lg:grid-cols-2')}>
        {budgets.length ? (
          <Card className={cn(!column && 'lg:col-span-2')}>
            <CardHeader>
              <CardTitle>Orçamento do mês</CardTitle>
              <CardDescription>
                {budgets.filter((b) => b.pct >= 100).length
                  ? `${budgets.filter((b) => b.pct >= 100).length} acima do limite`
                  : budgets.some((b) => b.pct >= 80)
                    ? 'Perto do limite em alguma categoria'
                    : 'Tudo dentro do limite'}
              </CardDescription>
              <CardAction>
                <Link to="/categorias" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                  Limites
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className={cn('grid gap-4', !column && 'sm:grid-cols-2')}>
              {budgets.slice(0, column ? 4 : 8).map(({ category, spent, limit, pct }) => (
                <div key={category.id} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="flex items-center gap-1.5 truncate">
                      {pct >= 80 ? <AlertTriangle className={cn('size-3.5 shrink-0', pct >= 100 ? 'text-neg' : 'text-signal')} aria-label="Atenção" /> : null}
                      {category.name}
                    </span>
                    <span className={cn('shrink-0 text-xs tabular-nums', pct >= 100 ? 'text-neg' : 'text-muted-foreground')}>
                      {formatBRL(spent)} de {formatBRL(limit)}
                    </span>
                  </div>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-foreground/8"
                    role="progressbar"
                    aria-label={`${category.name}: ${pct}% do limite`}
                    aria-valuenow={Math.min(pct, 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span
                      className={cn('block h-full', pct >= 100 ? 'bg-neg' : pct >= 80 ? 'bg-signal' : 'bg-pos')}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}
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

import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { goalProgress, mine, monthTransactions, recurringChecklist, summarize } from '@/lib/finance'
import { dayMonth, formatBRL, monthShort, percent } from '@/lib/format'
import { cn } from '@/lib/utils'

const hudTitle = 'hud text-[10px] group-data-[size=sm]/card:text-[10px] tracking-[0.24em] font-normal text-muted-foreground'

export function SummaryCards({ compact }: { compact: boolean }) {
  const db = useDB()
  const { me, month } = useMe()

  const summary = useMemo(
    () => summarize(monthTransactions(mine(db.transactions, me), month)),
    [db.transactions, me, month],
  )
  const checklist = useMemo(() => recurringChecklist(db, month, me), [db, month, me])
  const goals = useMemo(
    () =>
      mine(db.goals, me).map((g) => ({ goal: g, pct: percent(goalProgress(g, db).saved, g.target) })),
    [db, me],
  )

  const investments = useMemo(() => mine(db.investments, me).toSorted((a, b) => b.balance - a.balance), [db.investments, me])
  const invTotal = investments.reduce((s, i) => s + i.balance, 0)
  const withInvested = investments.filter((i) => i.invested !== undefined)
  const invGain = withInvested.reduce((s, i) => s + i.balance - (i.invested ?? 0), 0)

  const paid = checklist.filter((c) => c.paidBy).length
  const shownChecklist = compact ? checklist.filter((c) => !c.paidBy).slice(0, 3) : checklist
  const shownGoals = compact ? goals.slice(0, 2) : goals.slice(0, 3)

  return (
    <div className="flex flex-col gap-2.5 lg:gap-3.5">
      <Card size="sm">
        <CardHeader>
          <CardTitle className={hudTitle}>Resumo do mês</CardTitle>
          <CardAction className="hud text-[10px]">{monthShort(month)}</CardAction>
        </CardHeader>
        <CardContent>
          {compact ? (
            <div className="flex items-end justify-between">
              <div>
                <div className="figure text-3xl">{formatBRL(summary.balance)}</div>
                <div className="text-xs text-muted-foreground">saldo</div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="text-pos">+ {formatBRL(summary.income)}</div>
                <div className="text-neg">− {formatBRL(summary.expense)}</div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div>
                <div className="figure text-[26px] leading-tight">{formatBRL(summary.balance)}</div>
                <div className="text-xs text-muted-foreground">saldo do mês</div>
              </div>
              <div className="flex flex-col text-[12.5px]">
                <div className="flex justify-between py-1">
                  <span>Receitas</span>
                  <span className="text-pos tabular-nums">{formatBRL(summary.income)}</span>
                </div>
                <Separator />
                <div className="flex justify-between py-1">
                  <span>Despesas</span>
                  <span className="text-neg tabular-nums">{formatBRL(summary.expense)}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className={hudTitle}>Investimentos</CardTitle>
          <CardAction className="hud text-[10px]">
            {investments.length} {investments.length === 1 ? 'aplicação' : 'aplicações'}
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5">
          {investments.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum investimento ainda. Cadastre em Investimentos.</p>
          ) : (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className={compact ? 'figure text-3xl' : 'figure text-[26px] leading-tight'}>{formatBRL(invTotal)}</div>
                  <div className="text-xs text-muted-foreground">valor atual</div>
                </div>
                {withInvested.length ? (
                  <div className={cn('text-right text-xs tabular-nums', invGain >= 0 ? 'text-pos' : 'text-neg')}>
                    {invGain >= 0 ? '+' : '−'} {formatBRL(Math.abs(invGain))}
                    <div className="text-muted-foreground">rendimento</div>
                  </div>
                ) : null}
              </div>
              <ul className="flex flex-col">
                {investments.slice(0, compact ? 2 : 3).map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-1 text-[12.5px]">
                    <span className="truncate">{i.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{percent(i.balance, invTotal)}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className={hudTitle}>Recorrentes</CardTitle>
          <CardAction className="hud text-[10px]">
            {paid} de {checklist.length}
          </CardAction>
        </CardHeader>
        <CardContent>
          {checklist.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum recorrente cadastrado. Crie em Recorrentes.</p>
          ) : shownChecklist.length === 0 ? (
            <p className="text-xs text-muted-foreground">Tudo pago neste mês.</p>
          ) : (
            <ul className="flex flex-col">
              {shownChecklist.map((c) => (
                <li key={c.recurring.id} className="flex items-center gap-2 py-1 text-[12.5px]">
                  <span
                    aria-hidden
                    className={cn(
                      'grid size-3.5 place-items-center rounded-[3px] border border-line-strong',
                      c.paidBy && 'border-signal bg-signal text-primary-foreground',
                    )}
                  >
                    {c.paidBy ? <Check className="size-2.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="sr-only">{c.paidBy ? 'Pago:' : 'Pendente:'}</span>
                  {c.recurring.name}
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">{dayMonth(c.due)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className={hudTitle}>Metas</CardTitle>
          <CardAction className="hud text-[10px]">
            {goals.length} {goals.length === 1 ? 'ativa' : 'ativas'}
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {shownGoals.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma meta ainda.</p>
          ) : (
            shownGoals.map(({ goal, pct }) => (
              <div key={goal.id} className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[12.5px]">
                  <span>{goal.name}</span>
                  <span className="font-mono text-[11px] text-signal">{pct}%</span>
                </div>
                <Progress value={pct} aria-label={`${goal.name}: ${pct}%`} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}

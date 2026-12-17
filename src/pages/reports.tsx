import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts'
import { TabPage } from '@/components/shell/tab-page'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { byCategory, isApplication, mine, monthTransactions, summarize } from '@/lib/finance'
import type { Transaction } from '@/data/types'
import { addMonths, daysInMonth, formatBRL, monoColor, monthLabel, monthShort, percent } from '@/lib/format'

const AVG_MONTHS = 6

/** Períodos do gráfico principal: os dias do mês, os últimos 6 meses ou os últimos 12. */
type Period = 'mes' | 'semestre' | 'ano'
const PERIODS: { id: Period; label: string }[] = [
  { id: 'mes', label: 'Mês' },
  { id: 'semestre', label: 'Semestre' },
  { id: 'ano', label: 'Ano' },
]

const flowConfig = {
  entradas: { label: 'Entradas', color: 'var(--lf-pos)' },
  saidas: { label: 'Saídas', color: 'var(--lf-neg)' },
} satisfies ChartConfig

type FlowPoint = { label: string; tip: string; entradas: number; saidas: number; investido: number }

/** Aplicações (compra de ações, CDB...) do conjunto, em reais. Já estão nas saídas; aqui só o destaque. */
function invested(txs: readonly Transaction[]) {
  return txs.filter(isApplication).reduce((sum, t) => sum + t.amount, 0) / 100
}

function money(value: unknown, label: string) {
  return (
    <div className="flex w-full items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-foreground tabular-nums">{formatBRL(Math.round(Number(value) * 100))}</span>
    </div>
  )
}

export default function ReportsPage() {
  const db = useDB()
  const { me, month } = useMe()
  const scoped = useMemo(() => mine(db.transactions, me), [db.transactions, me])
  const monthTx = useMemo(() => monthTransactions(scoped, month), [scoped, month])

  const categories = useMemo(() => new Map(db.categories.map((c) => [c.id, c])), [db.categories])
  const totals = summarize(monthTx)
  const slices = useMemo(
    () =>
      byCategory(monthTx).map((s) => ({
        ...s,
        name: categories.get(s.categoryId)?.name ?? 'Sem categoria',
        value: s.total / 100,
        fill: monoColor(categories.get(s.categoryId)?.color),
      })),
    [monthTx, categories],
  )
  const pieConfig = useMemo<ChartConfig>(
    () => Object.fromEntries(slices.map((s) => [s.categoryId, { label: s.name, color: s.fill }])),
    [slices],
  )

  const [period, setPeriod] = useState<Period>('mes')
  const flow = useMemo<FlowPoint[]>(() => {
    if (period === 'mes') {
      const days = Array.from({ length: daysInMonth(month) }, (_, i) => ({
        label: String(i + 1),
        tip: `Dia ${i + 1}`,
        entradas: 0,
        saidas: 0,
        investido: 0,
      }))
      for (const t of monthTx) {
        const d = days[Number(t.date.slice(8, 10)) - 1]
        if (!d) continue
        if (t.type === 'receita') d.entradas += t.amount / 100
        else {
          d.saidas += t.amount / 100
          if (isApplication(t)) d.investido += t.amount / 100
        }
      }
      return days
    }
    const n = period === 'semestre' ? 6 : 12
    return Array.from({ length: n }, (_, i) => {
      const m = addMonths(month, i - n + 1)
      const txs = monthTransactions(scoped, m)
      const s = summarize(txs)
      return { label: monthShort(m), tip: monthLabel(m), entradas: s.income / 100, saidas: s.expense / 100, investido: invested(txs) }
    })
  }, [period, month, monthTx, scoped])
  const flowTotals = flow.reduce((acc, p) => ({ in: acc.in + p.entradas, out: acc.out + p.saidas, inv: acc.inv + p.investido }), { in: 0, out: 0, inv: 0 })
  const left = flowTotals.in - flowTotals.out
  const periodNote =
    period === 'mes' ? `Por dia, em ${monthLabel(month)}` : period === 'semestre' ? 'Últimos 6 meses' : 'Últimos 12 meses'

  const avgExpense =
    Array.from({ length: AVG_MONTHS }, (_, i) => summarize(monthTransactions(scoped, addMonths(month, -i))).expense).reduce((a, b) => a + b, 0) /
    AVG_MONTHS

  return (
    <TabPage title="Relatórios" description={monthLabel(month)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Despesas do mês" value={formatBRL(totals.expense)} note={`média de 6 meses: ${formatBRL(Math.round(avgExpense))}`} />
        <Stat label="Receitas do mês" value={formatBRL(totals.income)} note={entriesLabel(monthTx.filter((t) => t.type === 'receita').length)} />
        <Stat
          label="Saldo do mês"
          value={formatBRL(totals.balance)}
          note={totals.income > 0 ? `${percent(Math.max(0, totals.balance), totals.income)}% da renda sobrou` : 'sem receitas'}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Entradas e saídas</CardTitle>
          <CardDescription>{periodNote}</CardDescription>
          <CardAction>
            <ToggleGroup
              aria-label="Período do gráfico"
              variant="outline"
              size="sm"
              spacing={0}
              value={[period]}
              onValueChange={(v: string[]) => v[0] && setPeriod(v[0] as Period)}
            >
              {PERIODS.map((p) => (
                <ToggleGroupItem key={p.id} value={p.id}>
                  {p.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ChartContainer config={flowConfig} className="aspect-auto h-72 w-full lg:h-80">
            <BarChart data={flow} margin={{ left: 4, right: 4 }} barGap={period === 'mes' ? 1 : 4}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={period === 'semestre' ? 0 : 'preserveStartEnd'} minTickGap={6} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v))}
              />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.tip ?? '')}
                    formatter={(v, n) => money(v, flowConfig[n as keyof typeof flowConfig]?.label ?? String(n))}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="entradas" fill="var(--color-entradas)" radius={[3, 3, 0, 0]} maxBarSize={28} />
              <Bar dataKey="saidas" fill="var(--color-saidas)" radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartContainer>
          <dl aria-label="Totais do período" className="grid grid-cols-3 gap-2">
            <FlowTotal label="Entradas" value={flowTotals.in} className="text-pos" />
            <FlowTotal label="Saídas" value={flowTotals.out} className="text-neg" />
            <FlowTotal label="Saldo" value={left} className={left >= 0 ? 'text-pos' : 'text-neg'} />
          </dl>
          {flowTotals.inv > 0 ? (
            <p className="text-xs text-muted-foreground">
              As saídas incluem {formatBRL(Math.round(flowTotals.inv * 100))} aplicados em investimentos.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Gastos por categoria</CardTitle>
          <CardDescription>{monthLabel(month)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {slices.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Sem despesas neste mês</EmptyTitle>
                <EmptyDescription>Os gastos aparecem aqui conforme forem lançados.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <ChartContainer config={pieConfig} className="mx-auto aspect-square max-h-56 w-full">
                <PieChart>
                  <ChartTooltip
                    content={<ChartTooltipContent hideLabel formatter={(v, n) => money(v, String(pieConfig[String(n)]?.label ?? n))} />}
                  />
                  <Pie data={slices} dataKey="value" nameKey="categoryId" animationDuration={600} innerRadius="62%" strokeWidth={2} stroke="#000">
                    {slices.map((s) => (
                      <Cell key={s.categoryId} fill={s.fill} />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <ul className="flex flex-col gap-3">
                {slices.map((s) => {
                  const pct = percent(s.total, totals.expense)
                  return (
                    <li key={s.categoryId} className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 text-sm">
                        <span aria-hidden className="size-2 rounded-full" style={{ background: s.fill }} />
                        <span className="flex-1">{s.name}</span>
                        <span className="tabular-nums">{formatBRL(s.total)}</span>
                        <span className="w-10 text-right font-mono text-[11px] text-signal">{pct}%</span>
                      </div>
                      <Progress value={pct} aria-label={`${s.name}: ${pct}% dos gastos`} />
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

    </TabPage>
  )
}

function FlowTotal({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-foreground/3 px-2.5 py-2 sm:px-3">
      <dt className="hud truncate text-[9px]">{label}</dt>
      <dd className={`text-xs whitespace-nowrap tabular-nums sm:text-sm ${className}`}>{formatBRL(Math.round(value * 100))}</dd>
    </div>
  )
}

function entriesLabel(n: number) {
  return n === 1 ? '1 entrada' : `${n} entradas`
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription className="hud text-[10px]">{label}</CardDescription>
        <CardTitle className="figure text-3xl font-normal">{value}</CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{note}</CardContent>
    </Card>
  )
}

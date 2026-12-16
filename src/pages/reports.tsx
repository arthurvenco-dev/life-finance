import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts'
import { TabPage } from '@/components/shell/tab-page'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { byCategory, mine, monthTransactions, summarize } from '@/lib/finance'
import { addMonths, formatBRL, monoColor, monthLabel, monthShort, percent } from '@/lib/format'

const EVOLUTION_MONTHS = 6

const evolutionConfig = {
  receitas: { label: 'Receitas', color: 'var(--lf-pos)' },
  despesas: { label: 'Despesas', color: 'var(--lf-neg)' },
} satisfies ChartConfig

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

  const evolution = useMemo(
    () =>
      Array.from({ length: EVOLUTION_MONTHS }, (_, i) => {
        const m = addMonths(month, i - EVOLUTION_MONTHS + 1)
        const s = summarize(monthTransactions(scoped, m))
        return { mes: monthShort(m), receitas: s.income / 100, despesas: s.expense / 100, saldo: s.balance }
      }),
    [scoped, month],
  )
  const avgExpense = evolution.reduce((s, e) => s + e.despesas, 0) / EVOLUTION_MONTHS

  return (
    <TabPage title="Relatórios" description={monthLabel(month)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Despesas do mês" value={formatBRL(totals.expense)} note={`média de 6 meses: ${formatBRL(Math.round(avgExpense * 100))}`} />
        <Stat label="Receitas do mês" value={formatBRL(totals.income)} note={entriesLabel(monthTx.filter((t) => t.type === 'receita').length)} />
        <Stat
          label="Saldo do mês"
          value={formatBRL(totals.balance)}
          note={totals.income > 0 ? `${percent(Math.max(0, totals.balance), totals.income)}% da renda sobrou` : 'sem receitas'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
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

        <Card>
          <CardHeader>
            <CardTitle>Evolução mensal</CardTitle>
            <CardDescription>Receitas e despesas dos últimos {EVOLUTION_MONTHS} meses</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ChartContainer config={evolutionConfig} className="aspect-auto h-72 w-full">
              <BarChart data={evolution} margin={{ left: 4, right: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} />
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
                      formatter={(v, n) => money(v, evolutionConfig[n as keyof typeof evolutionConfig]?.label ?? String(n))}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="receitas" fill="var(--color-receitas)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="despesas" fill="var(--color-despesas)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {evolution.map((e) => (
                <li key={e.mes} className="flex flex-col gap-0.5 rounded-lg bg-white/3 px-2 py-1.5">
                  <span className="hud text-[9px]">{e.mes}</span>
                  <span className={e.saldo >= 0 ? 'text-xs text-pos tabular-nums' : 'text-xs text-neg tabular-nums'}>
                    {formatBRL(e.saldo)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </TabPage>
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

import { lazy, Suspense, useState, type FormEvent } from 'react'
import { FileUp, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { MoneyInput } from '@/components/forms/money-input'
import { INVESTMENT_TYPES } from '@/config/investment-types'
import { SimpleSelect } from '@/components/forms/simple-select'
import { TabPage } from '@/components/shell/tab-page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { addInvestment, deleteInvestment, updateInvestment } from '@/data/actions'
import { useDB } from '@/data/store'
import type { Investment, InvestmentType } from '@/data/types'
import { useMe } from '@/hooks/session-context'
import { mine } from '@/lib/finance'
import { centsToInput, dayMonth, formatBRL, parseBRL, percent, todayISO } from '@/lib/format'

const B3Dialog = lazy(() => import('@/components/import/b3-dialog'))

type DialogState = { investment?: Investment } | null

/** Rentabilidade com sinal (ex.: +4,2% ou −1,3%). */
function returnPct(balance: number, invested: number) {
  const pct = ((balance - invested) / invested) * 100
  return `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

export default function InvestmentsPage() {
  const db = useDB()
  const { me } = useMe()
  const [dialog, setDialog] = useState<DialogState>(null)
  const [b3Open, setB3Open] = useState(false)
  const all = mine(db.investments, me)
  // os vendidos ficam numa lista própria e fora dos totais
  const list = all.filter((i) => !i.soldDate).toSorted((a, b) => b.balance - a.balance)
  const sold = all.filter((i) => i.soldDate).toSorted((a, b) => (b.soldDate ?? '').localeCompare(a.soldDate ?? ''))
  const soldResult = sold.reduce((s, i) => s + (i.soldValue ?? 0) - (i.invested ?? 0), 0)

  const total = list.reduce((s, i) => s + i.balance, 0)
  const withInvested = list.filter((i) => i.invested !== undefined)
  const invested = withInvested.reduce((s, i) => s + (i.invested ?? 0), 0)
  const gain = withInvested.reduce((s, i) => s + i.balance, 0) - invested

  const typeTotals = new Map<InvestmentType, number>()
  for (const i of list) typeTotals.set(i.type, (typeTotals.get(i.type) ?? 0) + i.balance)
  const byType = [...typeTotals.entries()].toSorted((a, b) => b[1] - a[1])

  return (
    <TabPage
      title="Investimentos"
      description={`Total ${formatBRL(total)}`}
      actions={
        <>
          <Button variant="outline" onClick={() => setB3Open(true)}>
            <FileUp data-icon="inline-start" />
            Importar extrato B3
          </Button>
          <Button onClick={() => setDialog({})}>
            <Plus data-icon="inline-start" />
            Novo investimento
          </Button>
        </>
      }
    >
      {all.length === 0 ? (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Nenhum investimento ainda</EmptyTitle>
                <EmptyDescription>Cadastre suas aplicações à mão ou importe o Extrato de Movimentação da B3 (PDF).</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => setDialog({})}>Cadastrar investimento</Button>
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card size="sm">
              <CardHeader>
                <CardDescription className="hud text-[10px]">Valor atual</CardDescription>
                <CardTitle className="figure text-3xl font-normal">{formatBRL(total)}</CardTitle>
              </CardHeader>
            </Card>
            <Card size="sm">
              <CardHeader>
                <CardDescription className="hud text-[10px]">Aplicado</CardDescription>
                <CardTitle className="figure text-3xl font-normal">{withInvested.length ? formatBRL(invested) : '—'}</CardTitle>
              </CardHeader>
            </Card>
            <Card size="sm">
              <CardHeader>
                <CardDescription className="hud text-[10px]">Rendimento</CardDescription>
                <CardTitle className={`figure text-3xl font-normal ${gain >= 0 ? 'text-pos' : 'text-neg'}`}>
                  {withInvested.length ? `${gain >= 0 ? '+' : '−'} ${formatBRL(Math.abs(gain))}` : '—'}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section aria-labelledby="aplicacoes" className="flex flex-col gap-3">
              <h2 id="aplicacoes" className="hud text-[10px]">
                Aplicações
              </h2>
              {list.map((inv) => (
                <Card key={inv.id} size="sm">
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      {inv.name}
                      <Badge variant="outline">{INVESTMENT_TYPES[inv.type]}</Badge>
                      {inv.source === 'openfinance' ? <Badge variant="secondary">Open Finance</Badge> : null}
                    </CardTitle>
                    <CardDescription>
                      {inv.institution ? `${inv.institution} · ` : ''}atualizado em {dayMonth(inv.balanceDate)}
                    </CardDescription>
                    {inv.source === 'manual' ? (
                      <CardAction>
                        <Button variant="ghost" size="icon-sm" aria-label={`Editar ${inv.name}`} onClick={() => setDialog({ investment: inv })}>
                          <Pencil />
                        </Button>
                      </CardAction>
                    ) : null}
                  </CardHeader>
                  <CardContent className="flex items-baseline justify-between gap-3">
                    <span className="figure text-2xl">{formatBRL(inv.balance)}</span>
                    {inv.invested !== undefined ? (
                      <span className={`text-xs tabular-nums ${inv.balance >= inv.invested ? 'text-pos' : 'text-neg'}`}>
                        aplicado {formatBRL(inv.invested)}
                        {inv.invested > 0 ? ` · ${returnPct(inv.balance, inv.invested)}` : ''}
                      </span>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
              {list.length === 0 ? <p className="text-sm text-muted-foreground">Nada aplicado no momento.</p> : null}

              {sold.length ? (
                <>
                  <h2 id="vendidos" className="hud mt-4 flex justify-between gap-3 text-[10px]">
                    <span>Vendidos ({sold.length})</span>
                    <span className={soldResult >= 0 ? 'text-pos' : 'text-neg'}>
                      resultado {soldResult >= 0 ? '+' : '−'} {formatBRL(Math.abs(soldResult))}
                    </span>
                  </h2>
                  <ul aria-labelledby="vendidos" className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card/60">
                    {sold.map((inv) => {
                      const result = (inv.soldValue ?? 0) - (inv.invested ?? 0)
                      return (
                        <li key={inv.id} className="flex items-center gap-3 px-4 py-3">
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="truncate">{inv.name}</span>
                              <Badge variant="outline">{INVESTMENT_TYPES[inv.type]}</Badge>
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              custou {formatBRL(inv.invested ?? 0)} · vendido por {formatBRL(inv.soldValue ?? 0)} em {dayMonth(inv.soldDate ?? inv.balanceDate)}
                            </span>
                          </div>
                          <span className={`text-sm whitespace-nowrap tabular-nums ${result >= 0 ? 'text-pos' : 'text-neg'}`}>
                            {result >= 0 ? '+' : '−'} {formatBRL(Math.abs(result))}
                          </span>
                          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${inv.name}`} onClick={() => setDialog({ investment: inv })}>
                            <Pencil />
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : null}
            </section>

            {byType.length ? (
              <section aria-labelledby="por-tipo" className="flex flex-col gap-3">
                <h2 id="por-tipo" className="hud text-[10px]">
                  Por tipo
                </h2>
                <Card size="sm">
                  <CardContent className="flex flex-col gap-3">
                    {byType.map(([type, value]) => {
                      const pct = percent(value, total)
                      return (
                        <div key={type} className="flex flex-col gap-1.5">
                          <div className="flex justify-between text-sm">
                            <span>{INVESTMENT_TYPES[type]}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {formatBRL(value)} · {pct}%
                            </span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-foreground/8">
                            <span className="block h-full bg-signal" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </CardContent>
                </Card>
              </section>
            ) : null}
          </div>
        </>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {dialog ? <InvestmentForm investment={dialog.investment} onDone={() => setDialog(null)} /> : null}
        </DialogContent>
      </Dialog>
      {b3Open ? (
        <Suspense fallback={null}>
          <B3Dialog open={b3Open} onOpenChange={setB3Open} />
        </Suspense>
      ) : null}
    </TabPage>
  )
}

function InvestmentForm({ investment, onDone }: { investment?: Investment; onDone: () => void }) {
  const { me } = useMe()
  const isSold = !!investment?.soldDate
  const [name, setName] = useState(investment?.name ?? '')
  const [type, setType] = useState<InvestmentType>(investment?.type ?? 'renda_fixa')
  const [institution, setInstitution] = useState(investment?.institution ?? '')
  const [balance, setBalance] = useState(investment ? centsToInput(investment.balance) : '')
  const [invested, setInvested] = useState(investment?.invested !== undefined ? centsToInput(investment.invested) : '')
  // resgate total: abre os campos de data e valor recebido
  const [redeeming, setRedeeming] = useState(isSold)
  const [soldValue, setSoldValue] = useState(investment ? centsToInput(investment.soldValue ?? investment.balance) : '')
  const [soldDate, setSoldDate] = useState(investment?.soldDate ?? todayISO())
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Dê um nome ao investimento.')
    const investedCents = invested.trim() ? parseBRL(invested) : undefined
    if (invested.trim() && (investedCents === null || investedCents === undefined || investedCents < 0)) return setError('Valor aplicado inválido.')
    const base = { name: name.trim(), type, institution: institution.trim() }

    if (investment && redeeming) {
      const soldCents = parseBRL(soldValue)
      if (soldCents === null || soldCents < 0) return setError('Informe quanto você recebeu no resgate.')
      if (!soldDate) return setError('Informe a data do resgate.')
      // sem valor aplicado, o custo é o último valor atual (resultado zero em vez de inventado)
      const cost = investedCents ?? investment.invested ?? investment.balance
      updateInvestment(investment.id, { ...base, invested: cost, balance: 0, balanceDate: soldDate, soldDate, soldValue: soldCents })
      toast.success(isSold ? 'Resgate atualizado' : `${base.name} marcado como resgatado`)
      return onDone()
    }

    const balanceCents = parseBRL(balance)
    if (balanceCents === null || balanceCents < 0) return setError('Informe o valor atual.')
    const data = { ...base, balance: balanceCents, invested: investedCents ?? undefined, balanceDate: todayISO() }
    if (investment) {
      updateInvestment(investment.id, data)
      toast.success('Investimento atualizado')
    } else {
      addInvestment({ ...data, ownerId: me })
      toast.success('Investimento cadastrado')
    }
    onDone()
  }

  const reopen = () => {
    if (!investment) return
    updateInvestment(investment.id, { balance: investment.soldValue ?? 0, balanceDate: todayISO(), soldDate: undefined, soldValue: undefined })
    toast.success(`${investment.name} voltou para as aplicações`)
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{isSold ? 'Investimento resgatado' : investment ? 'Editar investimento' : 'Novo investimento'}</DialogTitle>
        <DialogDescription>
          {redeeming
            ? 'Resgatado por inteiro: sai dos totais e vai para a lista de vendidos, com o resultado.'
            : 'Ao salvar, o valor atual fica registrado com a data de hoje.'}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="inv-name">Nome</FieldLabel>
          <Input id="inv-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: CDB 110% CDI" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="inv-type">Tipo</FieldLabel>
            <SimpleSelect
              id="inv-type"
              value={type}
              onChange={(v) => setType(v as InvestmentType)}
              options={Object.entries(INVESTMENT_TYPES).map(([value, label]) => ({ value, label }))}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="inv-inst">Instituição</FieldLabel>
            <Input id="inv-inst" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Ex.: Nubank" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {redeeming ? (
            <Field>
              <FieldLabel htmlFor="inv-sold">Recebido no resgate (R$)</FieldLabel>
              <MoneyInput id="inv-sold" value={soldValue} onChange={(e) => setSoldValue(e.target.value)} />
            </Field>
          ) : (
            <Field>
              <FieldLabel htmlFor="inv-balance">Valor atual (R$)</FieldLabel>
              <MoneyInput id="inv-balance" value={balance} onChange={(e) => setBalance(e.target.value)} />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="inv-invested">{redeeming ? 'Aplicado (custo)' : 'Aplicado (opcional)'}</FieldLabel>
            <MoneyInput id="inv-invested" value={invested} onChange={(e) => setInvested(e.target.value)} />
          </Field>
        </div>
        {redeeming ? (
          <Field>
            <FieldLabel htmlFor="inv-sold-date">Data do resgate</FieldLabel>
            <Input id="inv-sold-date" type="date" value={soldDate} max={todayISO()} onChange={(e) => setSoldDate(e.target.value)} />
          </Field>
        ) : null}
        {investment && !isSold ? (
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setRedeeming((r) => !r)}>
            {redeeming ? 'Cancelar resgate' : 'Marcar como resgatado'}
          </Button>
        ) : null}
        {isSold ? (
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={reopen}>
            Desfazer resgate
          </Button>
        ) : null}
        {error ? <FieldError>{error}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        {investment ? (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => {
              deleteInvestment(investment.id)
              toast.success('Investimento excluído')
              onDone()
            }}
          >
            Excluir
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{investment && redeeming && !isSold ? 'Marcar resgate' : investment ? 'Salvar' : 'Cadastrar'}</Button>
      </DialogFooter>
    </form>
  )
}

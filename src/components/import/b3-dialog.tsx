import { useState, type ChangeEvent } from 'react'
import { FileUp } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SimpleSelect } from '@/components/forms/simple-select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { INVESTMENT_TYPES } from '@/config/investment-types'
import { addCategory, addInvestment, addTransactions, updateInvestment } from '@/data/actions'
import { useDB } from '@/data/store'
import type { DB, Investment } from '@/data/types'
import { useMe } from '@/hooks/session-context'
import { identifyAsset, parseB3PDF, type B3Position, type B3Row, type B3Statement } from '@/lib/importers/b3'
import { PdfReadError } from '@/lib/importers/pdf'
import { dayMonth, formatBRL, normalizeText } from '@/lib/format'

const MAX_BYTES = 15 * 1024 * 1024

/** Chave de um provento, para não lançar o mesmo duas vezes ao importar de novo. */
function incomeKey(r: B3Row) {
  return `b3|${r.date}|${normalizeText(r.product)}|${r.value}`
}

/** Categoria das entradas de proventos: usa uma existente (Rendimentos, Dividendos ou Investimentos) ou cria Rendimentos. */
function incomeCategory(db: DB) {
  const found = ['rendimentos', 'dividendos', 'proventos', 'investimentos'].map((n) => db.categories.find((c) => normalizeText(c.name) === n)).find(Boolean)
  return found ?? addCategory('Rendimentos', '#c4c3bf')
}

function incomeLabel(r: B3Row) {
  const movement = r.movement.charAt(0).toUpperCase() + r.movement.slice(1).toLowerCase()
  return `${movement}: ${identifyAsset(r.product, r.institution)?.name ?? r.product}`
}

type Step = { kind: 'file'; error?: string; reading?: boolean } | { kind: 'review'; statement: B3Statement; selected: Set<string> }

function isPdf(bytes: Uint8Array) {
  return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 // %PDF
}

/** O investimento da aba que corresponde a um ativo do extrato (mesmo tipo e nome). */
function findExisting(list: Investment[], pos: B3Position) {
  return list.find((i) => i.type === pos.type && normalizeText(i.name) === normalizeText(pos.name))
}

/**
 * Ativo aberto que já está na aba com outro valor aplicado: provavelmente você ajustou à mão
 * (ex.: caixinha com resgates que a B3 não informa). Começa desmarcado para não sobrescrever.
 */
function editedInApp(list: Investment[], pos: B3Position) {
  const match = findExisting(list, pos)
  return !pos.closed && !!match && !match.soldDate && match.invested !== undefined && match.invested !== pos.invested
}

/** Ativos que entram: os ainda aplicados e os vendidos/resgatados no período. */
function importable(positions: B3Position[]) {
  return positions.filter((p) => (p.closed ? p.soldCost > 0 : p.invested > 0))
}

/**
 * Importa o Extrato de Movimentação da B3 (PDF) para a aba Investimentos, um investimento por ativo:
 * os aplicados com o custo (preço médio); os vendidos marcados como vendidos, com custo, valor da venda e resultado.
 */
export default function B3Dialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const db = useDB()
  const { me } = useMe()
  const [step, setStep] = useState<Step>({ kind: 'file' })
  const mineList = db.investments.filter((i) => i.ownerId === me)
  const accounts = db.accounts.filter((a) => a.ownerId === me)
  // proventos como entrada: desligado por padrão, porque muitas vezes já vêm pelo extrato do banco
  const [launchIncome, setLaunchIncome] = useState(false)
  const [incomeAccount, setIncomeAccount] = useState('')
  const imported = new Set(db.transactions.filter((t) => t.ownerId === me && t.importKey?.startsWith('b3|')).map((t) => t.importKey))
  const newIncome = step.kind === 'review' ? step.statement.incomeRows.filter((r) => !imported.has(incomeKey(r))) : []
  const accountId = incomeAccount || accounts[0]?.id || ''
  const willLaunch = launchIncome && newIncome.length > 0 && !!accountId

  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) setStep({ kind: 'file' })
  }

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_BYTES) return setStep({ kind: 'file', error: 'Arquivo grande demais (máximo de 15 MB).' })
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    if (!isPdf(head)) return setStep({ kind: 'file', error: 'Escolha o PDF do extrato da B3.' })
    setStep({ kind: 'file', reading: true })
    try {
      const statement = await parseB3PDF(file)
      const preselected = importable(statement.positions).filter((p) => !editedInApp(mineList, p))
      setStep({ kind: 'review', statement, selected: new Set(preselected.map((p) => p.key)) })
    } catch (err) {
      setStep({ kind: 'file', error: err instanceof PdfReadError ? err.message : 'Não consegui ler esse extrato.' })
    }
  }

  const confirm = () => {
    if (step.kind !== 'review') return
    let created = 0
    let updated = 0
    for (const pos of importable(step.statement.positions)) {
      if (!step.selected.has(pos.key)) continue
      const existing = findExisting(mineList, pos)
      if (pos.closed) {
        // vendido: custo em "aplicado", valor atual 0 e o valor da venda guardado
        const sold = { invested: pos.soldCost, balance: 0, balanceDate: pos.lastDate, soldDate: pos.lastDate, soldValue: pos.soldValue }
        if (existing) {
          updateInvestment(existing.id, sold)
          updated++
        } else {
          addInvestment({ ownerId: me, name: pos.name, type: pos.type, institution: pos.institution, ...sold })
          created++
        }
        continue
      }
      if (existing?.soldDate) {
        // comprado de novo depois de vendido: volta a ser um investimento aberto
        updateInvestment(existing.id, { invested: pos.invested, balance: pos.invested, balanceDate: pos.lastDate, soldDate: undefined, soldValue: undefined })
        updated++
      } else if (existing) {
        // o custo vem do extrato; o valor atual anda junto com a diferença de custo
        const before = existing.invested ?? existing.balance
        updateInvestment(existing.id, {
          invested: pos.invested,
          balance: Math.max(0, existing.balance + pos.invested - before),
          institution: existing.institution || pos.institution,
        })
        updated++
      } else {
        addInvestment({
          ownerId: me,
          name: pos.name,
          type: pos.type,
          institution: pos.institution,
          invested: pos.invested,
          balance: pos.invested,
          balanceDate: pos.lastDate,
        })
        created++
      }
    }
    if (willLaunch) {
      const category = incomeCategory(db)
      addTransactions(
        newIncome.map((r) => ({
          type: 'receita' as const,
          amount: r.value ?? 0,
          date: r.date,
          description: incomeLabel(r),
          categoryId: category.id,
          accountId,
          ownerId: me,
          importKey: incomeKey(r),
        })),
      )
    }
    const parts = [
      created && `${created} ${created === 1 ? 'investimento novo' : 'investimentos novos'}`,
      updated && `${updated} ${updated === 1 ? 'atualizado' : 'atualizados'}`,
      willLaunch && `${newIncome.length} ${newIncome.length === 1 ? 'provento lançado' : 'proventos lançados'}`,
    ].filter(Boolean)
    toast.success(parts.length ? parts.join(', ') : 'Nada para importar')
    close(false)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar extrato da B3</DialogTitle>
          <DialogDescription>
            {step.kind === 'review' && step.statement.period
              ? `Movimentações de ${formatDate(step.statement.period.from)} a ${formatDate(step.statement.period.to)}.`
              : 'Use o Extrato de Movimentação em PDF: investidor.b3.com.br → Extratos → Movimentação. Quanto maior o período, mais certo o preço médio.'}
          </DialogDescription>
        </DialogHeader>

        {step.kind === 'file' ? (
          <div className="flex flex-col gap-3">
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground transition-colors hover:bg-foreground/3">
              <FileUp className="size-6" aria-hidden />
              {step.reading ? 'Lendo o extrato…' : 'Escolher o PDF da B3'}
              <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={read} disabled={step.reading} />
            </label>
            {step.error ? (
              <Alert variant="destructive">
                <AlertTitle>Não deu para importar</AlertTitle>
                <AlertDescription>{step.error}</AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : (
          <>
            <Review statement={step.statement} selected={step.selected} existing={mineList} onToggle={(key) => setStep(toggle(step, key))} />
            {step.statement.incomeRows.length ? (
              <section aria-labelledby="b3-proventos" className="flex flex-col gap-2 rounded-lg border border-border px-3 py-3">
                <h3 id="b3-proventos" className="hud text-[10px]">
                  Proventos ({step.statement.incomeRows.length}) · <span className="text-pos">{formatBRL(step.statement.income)}</span>
                </h3>
                {newIncome.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Todos já foram lançados como entrada.</p>
                ) : accounts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Cadastre uma conta para lançar os proventos como entrada.</p>
                ) : (
                  <>
                    <label className="flex items-start gap-3 text-sm">
                      <Checkbox checked={launchIncome} onCheckedChange={(v) => setLaunchIncome(v === true)} className="mt-0.5" />
                      <span>
                        Lançar {newIncome.length} {newIncome.length === 1 ? 'provento' : 'proventos'} como entrada
                        <span className="block text-xs text-muted-foreground">
                          Deixe desmarcado se eles já aparecem no extrato do banco, senão contam duas vezes.
                        </span>
                      </span>
                    </label>
                    {launchIncome && accounts.length > 1 ? (
                      <SimpleSelect
                        aria-label="Conta que recebeu os proventos"
                        value={accountId}
                        onChange={setIncomeAccount}
                        options={accounts.map((a) => ({ value: a.id, label: a.name }))}
                        className="w-56"
                      />
                    ) : null}
                  </>
                )}
              </section>
            ) : null}
          </>
        )}

        {step.kind === 'review' ? (
          <DialogFooter>
            <Button variant="ghost" onClick={() => setStep({ kind: 'file' })}>
              Trocar arquivo
            </Button>
            <Button onClick={confirm} disabled={step.selected.size === 0 && !willLaunch}>
              {step.selected.size || !willLaunch ? `Importar ${step.selected.size} ${step.selected.size === 1 ? 'ativo' : 'ativos'}` : 'Lançar proventos'}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function toggle(step: Extract<Step, { kind: 'review' }>, key: string): Step {
  const selected = new Set(step.selected)
  if (selected.has(key)) selected.delete(key)
  else selected.add(key)
  return { ...step, selected }
}

function formatDate(iso: string) {
  return iso.split('-').reverse().join('/')
}

function Review({
  statement,
  selected,
  existing,
  onToggle,
}: {
  statement: B3Statement
  selected: Set<string>
  existing: Investment[]
  onToggle: (key: string) => void
}) {
  const open = statement.positions.filter((p) => !p.closed && p.invested > 0)
  const closed = statement.positions.filter((p) => p.closed && p.soldCost > 0)
  return (
    <div className="flex max-h-[60svh] flex-col gap-4 overflow-y-auto">
      <section aria-labelledby="b3-abertos" className="flex flex-col gap-2">
        <h3 id="b3-abertos" className="hud text-[10px]">
          Ainda aplicados ({open.length})
        </h3>
        {open.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum ativo aberto nesse extrato.</p> : null}
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {open.map((p) => {
            const match = findExisting(existing, p)
            return (
              <li key={p.key} className="flex items-center gap-3 px-3 py-2.5">
                <Checkbox checked={selected.has(p.key)} onCheckedChange={() => onToggle(p.key)} aria-label={`Importar ${p.name}`} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="truncate">{p.name}</span>
                    <Badge variant="outline">{INVESTMENT_TYPES[p.type]}</Badge>
                    <Badge variant={match ? 'secondary' : 'default'}>{match ? 'Atualiza' : 'Novo'}</Badge>
                    {editedInApp(existing, p) ? <Badge variant="outline">Diferente na aba</Badge> : null}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {editedInApp(existing, p) && match
                      ? `Na aba: aplicado ${formatBRL(match.invested ?? 0)}, valor atual ${formatBRL(match.balance)}. Marque só se o extrato estiver certo.`
                      : `${p.institution} · última movimentação em ${dayMonth(p.lastDate)}`}
                  </span>
                </div>
                <span className="text-sm whitespace-nowrap tabular-nums">{formatBRL(p.invested)}</span>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          O valor é o custo (preço médio do que ainda está aplicado). O extrato não traz a cotação de hoje: atualize o valor atual de cada um quando conferir.
        </p>
      </section>

      {closed.length ? (
        <section aria-labelledby="b3-vendidos" className="flex flex-col gap-2">
          <h3 id="b3-vendidos" className="hud text-[10px]">
            Vendidos ou resgatados ({closed.length})
          </h3>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {closed.map((p) => {
              const result = p.soldValue - p.soldCost
              return (
                <li key={p.key} className="flex items-center gap-3 px-3 py-2.5">
                  <Checkbox checked={selected.has(p.key)} onCheckedChange={() => onToggle(p.key)} aria-label={`Importar ${p.name}`} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="truncate">{p.name}</span>
                      <Badge variant="outline">{INVESTMENT_TYPES[p.type]}</Badge>
                      <Badge variant="secondary">{findExisting(existing, p) ? 'Atualiza' : 'Vendido'}</Badge>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      custou {formatBRL(p.soldCost)} · vendido por {formatBRL(p.soldValue)} em {dayMonth(p.lastDate)}
                    </span>
                  </div>
                  <span className={`text-sm whitespace-nowrap tabular-nums ${result >= 0 ? 'text-pos' : 'text-neg'}`}>
                    {result >= 0 ? '+' : '−'} {formatBRL(Math.abs(result))}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

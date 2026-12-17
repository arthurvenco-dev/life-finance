import { useMemo, useRef, useState, type DragEvent } from 'react'
import { FileUp, Link2, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { SimpleSelect } from '@/components/forms/simple-select'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { addCategory, addInvestment, addTransactions, learnRule, updateAccount, updateInvestment } from '@/data/actions'
import { getDB, useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { accountBalance } from '@/lib/finance'
import { applyMapping, guessMapping, parseCSV, type ColumnMapping } from '@/lib/importers/csv'
import { readText } from '@/lib/importers/decode'
import { parseOFX } from '@/lib/importers/ofx'
import { parsePDF } from '@/lib/importers/pdf'
import { buildReview, INVESTMENT_CATEGORY, investmentCategoryId, type ReviewRow } from '@/lib/importers/review'
import { dayMonth, formatBRL, normalizeText } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Extratos em PDF (até 15 MB), CSV ou OFX (até 5 MB). A checagem é pelo conteúdo, não pelo
 * "tipo" que o aparelho informa: no celular um CSV chega como text/comma-separated-values,
 * application/octet-stream ou sem tipo, e às vezes sem extensão no nome.
 */
const MAX_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 5000
const NOT_STATEMENT = /\.(xlsx?|ods|numbers|docx?|jpe?g|png|heic|webp|gif|zip|rar)$/i
const MAX_PDF_BYTES = 15 * 1024 * 1024

function checkFile(file: File): string | null {
  if (NOT_STATEMENT.test(file.name)) {
    return /\.(xlsx?|ods|numbers)$/i.test(file.name)
      ? 'Planilha do Excel não é lida direto. No app do banco (ou no Excel), exporte/salve como CSV.'
      : 'Esse arquivo não é um extrato. No app do banco, exporte o extrato em PDF, CSV ou OFX.'
  }
  if (file.size === 0) return 'O arquivo está vazio.'
  if (/\.pdf$/i.test(file.name)) return file.size > MAX_PDF_BYTES ? 'O PDF passa de 15 MB. Exporte um período menor.' : null
  if (file.size > MAX_BYTES) return 'O arquivo passa de 5 MB. Exporte um período menor.'
  return null
}

/** Texto com cara de binário (arquivo que não é extrato). */
function looksBinary(text: string) {
  const sample = text.slice(0, 4000)
  if (sample.includes('\u0000')) return true
  let odd = 0
  for (let i = 0; i < sample.length; i++) {
    const c = sample.charCodeAt(i)
    if ((c >= 1 && c <= 8) || (c >= 14 && c <= 31)) odd++
  }
  return odd > sample.length * 0.02
}

type Step =
  | { kind: 'file' }
  | { kind: 'map'; rows: string[][]; mapping: ColumnMapping }
  | { kind: 'review'; source: 'ofx' | 'csv'; rows: ReviewRow[]; bankBalance?: { value: number; date: string }; skipped: number }

export default function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
        {open ? <ImportFlow onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ImportFlow({ onDone }: { onDone: () => void }) {
  const db = useDB()
  const { me } = useMe()
  const myAccounts = db.accounts.filter((a) => a.ownerId === me)
  const [accountId, setAccountId] = useState(myAccounts[0]?.id ?? '')
  const [step, setStep] = useState<Step>({ kind: 'file' })
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const fallbackCategory = db.categories.find((c) => c.name === 'Outros')?.id ?? db.categories[0]?.id ?? ''

  const handleFile = async (file: File) => {
    setError(null)
    if (!accountId) return setError('Escolha a conta do extrato.')
    const problem = checkFile(file)
    if (problem) return setError(problem)
    try {
      const head = new Uint8Array(await file.slice(0, 5).arrayBuffer())
      if (String.fromCharCode(...head) === '%PDF-') {
        const rows = await parsePDF(file)
        if (rows.length === 0) throw new Error('Não encontrei lançamentos nesse PDF. Se o banco permitir, exporte o extrato em CSV ou OFX.')
        if (rows.length > MAX_ROWS) throw new Error(`O arquivo tem mais de ${MAX_ROWS} lançamentos. Exporte um período menor.`)
        setStep({ kind: 'review', source: 'csv', rows: buildReview(getDB(), rows, accountId, fallbackCategory), skipped: 0 })
        return
      }
      const text = await readText(file)
      if (looksBinary(text)) throw new Error('O arquivo não é um extrato de texto. Exporte o extrato em CSV ou OFX.')
      const hasOFX = /OFXHEADER|<OFX>/i.test(text)
      if (/\.ofx$/i.test(file.name) && !hasOFX) throw new Error('O arquivo .ofx não tem o conteúdo de um extrato OFX.')
      const isOFX = hasOFX
      if (isOFX) {
        const st = parseOFX(text)
        setStep({ kind: 'review', source: 'ofx', rows: buildReview(getDB(), st.rows, accountId, fallbackCategory), bankBalance: st.bankBalance, skipped: 0 })
      } else {
        const rows = parseCSV(text)
        if (rows.length < 1) throw new Error('O arquivo está vazio.')
        if (rows.length > MAX_ROWS) throw new Error(`O arquivo tem mais de ${MAX_ROWS} linhas. Exporte um período menor.`)
        if (!rows.some((r) => r.length >= 2)) throw new Error('Não encontrei colunas nesse arquivo. Confira se é o extrato em CSV (colunas separadas por ; ou ,).')
        setStep({ kind: 'map', rows, mapping: guessMapping(rows) })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.')
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) void handleFile(f)
  }

  if (myAccounts.length === 0) {
    return (
      <DialogHeader>
        <DialogTitle>Importar extrato</DialogTitle>
        <DialogDescription>Crie uma conta sua na aba Gastos antes de importar.</DialogDescription>
      </DialogHeader>
    )
  }

  if (step.kind === 'file') {
    return (
      <div className="flex flex-col gap-5">
        <DialogHeader>
          <DialogTitle>Importar extrato</DialogTitle>
          <DialogDescription>PDF, CSV ou OFX do seu banco. Você revisa tudo antes de importar.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="imp-acc">Conta do extrato</FieldLabel>
            <SimpleSelect id="imp-acc" value={accountId} onChange={setAccountId} options={myAccounts.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex flex-col items-center gap-2 rounded-xl border border-dashed border-input px-6 py-10 text-center transition-colors hover:border-signal/60 focus-visible:border-signal focus-visible:outline-none',
              dragging && 'border-signal bg-accent',
            )}
          >
            <FileUp className="size-6 text-signal" />
            <span className="text-sm">Toque para escolher o extrato (ou solte o arquivo aqui)</span>
            <span className="hud text-[10px]">.pdf · .csv · .ofx</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            // Sem filtro de tipo: no celular o filtro escondia extratos válidos. O conteúdo é checado ao abrir.
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleFile(f)
              e.target.value = ''
            }}
          />
          {error ? (
            <Alert variant="destructive">
              <AlertTitle>Não foi possível ler o arquivo</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </FieldGroup>
      </div>
    )
  }

  if (step.kind === 'map') {
    return <MapStep key="map" rows={step.rows} initial={step.mapping} onBack={() => setStep({ kind: 'file' })} onNext={(mapping) => {
      const { rows, skipped } = applyMapping(step.rows, mapping)
      if (rows.length === 0) return setError('Nenhuma linha válida com esse mapeamento. Confira as colunas de data e valor.')
      setError(null)
      setStep({ kind: 'review', source: 'csv', rows: buildReview(getDB(), rows, accountId, fallbackCategory), skipped })
    }} error={error} />
  }

  return (
    <ReviewStep
      key="review"
      accountId={accountId}
      step={step}
      onBack={() => setStep({ kind: 'file' })}
      onDone={onDone}
    />
  )
}

function MapStep({
  rows,
  initial,
  onBack,
  onNext,
  error,
}: {
  rows: string[][]
  initial: ColumnMapping
  onBack: () => void
  onNext: (m: ColumnMapping) => void
  error: string | null
}) {
  const [m, setM] = useState(initial)
  const width = Math.max(...rows.slice(0, 6).map((r) => r.length))
  const columns = Array.from({ length: width }, (_, i) => ({
    value: String(i),
    label: m.hasHeader && rows[0][i] ? rows[0][i] : `Coluna ${i + 1}`,
  }))
  const optional = [{ value: '-1', label: 'Não usar' }, ...columns]
  const preview = (m.hasHeader ? rows.slice(1) : rows).slice(0, 4)
  const set = (k: keyof ColumnMapping) => (v: string) => setM((p) => ({ ...p, [k]: Number(v) }))
  const split = m.credit >= 0 && m.debit >= 0

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Mapear colunas do CSV</DialogTitle>
        <DialogDescription>Diga onde estão a data, a descrição e o valor. Valores negativos viram despesa.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field orientation="horizontal">
          <Checkbox id="map-header" checked={m.hasHeader} onCheckedChange={(c) => setM((p) => ({ ...p, hasHeader: c === true }))} />
          <FieldLabel htmlFor="map-header" className="font-normal">
            A primeira linha é cabeçalho
          </FieldLabel>
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="map-date">Data</FieldLabel>
            <SimpleSelect id="map-date" value={String(m.date)} onChange={set('date')} options={columns} />
          </Field>
          <Field>
            <FieldLabel htmlFor="map-desc">Descrição</FieldLabel>
            <SimpleSelect id="map-desc" value={String(m.description)} onChange={set('description')} options={columns} />
          </Field>
          <Field>
            <FieldLabel htmlFor="map-amount">Valor</FieldLabel>
            <SimpleSelect id="map-amount" value={String(m.amount)} onChange={set('amount')} options={columns} disabled={split} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="map-credit">Entradas (opcional)</FieldLabel>
            <SimpleSelect id="map-credit" value={String(m.credit)} onChange={set('credit')} options={optional} />
          </Field>
          <Field>
            <FieldLabel htmlFor="map-debit">Saídas (opcional)</FieldLabel>
            <SimpleSelect id="map-debit" value={String(m.debit)} onChange={set('debit')} options={optional} />
          </Field>
        </div>
        <FieldDescription>Use entradas e saídas quando o banco separa os valores em duas colunas.</FieldDescription>
      </FieldGroup>

      <div className="overflow-x-auto rounded-lg ring-1 ring-border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.value} className="font-mono text-[11px]">
                  {c.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.map((r, i) => (
              <TableRow key={i}>
                {columns.map((c, j) => (
                  <TableCell key={c.value} className="max-w-48 truncate text-xs">
                    {r[j]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Nada para importar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter>
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
        <Button onClick={() => onNext(m)}>Revisar lançamentos</Button>
      </DialogFooter>
    </div>
  )
}

const STATUS_LABEL = { novo: 'Novo', importado: 'Já importado', duplicado: 'Possível duplicado' } as const

function ReviewStep({
  accountId,
  step,
  onBack,
  onDone,
}: {
  accountId: string
  step: Extract<Step, { kind: 'review' }>
  onBack: () => void
  onDone: () => void
}) {
  const db = useDB()
  const { me } = useMe()
  const [rows, setRows] = useState(step.rows)
  const categoryOptions = useMemo(() => db.categories.map((c) => ({ value: c.id, label: c.name })), [db.categories])
  const account = db.accounts.find((a) => a.id === accountId)
  const selected = rows.filter((r) => r.include)
  const counts = {
    novo: rows.filter((r) => r.status === 'novo').length,
    importado: rows.filter((r) => r.status === 'importado').length,
    duplicado: rows.filter((r) => r.status === 'duplicado').length,
  }

  const patch = (key: string, p: Partial<ReviewRow>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...p } : r)))

  const after = useMemo(() => {
    if (!account) return 0
    const delta = selected.reduce((s, r) => s + (r.type === 'receita' ? r.cents : -r.cents), 0)
    return accountBalance(account, db) + delta
  }, [account, db, selected])

  const invCatId = investmentCategoryId(db)
  const investmentCount = selected.filter((r) => r.asInvestment).length

  /** Liga ou desliga a linha como investimento, trocando a categoria junto. */
  const toggleInvestment = (r: ReviewRow) =>
    patch(r.key, r.asInvestment ? { asInvestment: false, categoryId: r.baseCategory } : { asInvestment: true, categoryId: invCatId ?? r.categoryId })

  const confirm = () => {
    for (const r of selected) {
      if (r.asInvestment) continue
      const original = step.rows.find((o) => o.key === r.key)
      if (original && original.categoryId !== r.categoryId) learnRule(r.description, r.categoryId)
    }

    // Investimentos: categoria "Investimentos" (criada se faltar) e soma/desconto na aba Investimentos.
    const invRows = selected.filter((r) => r.asInvestment && r.investment)
    let categoryForInvestments = invCatId
    if (invRows.length && !categoryForInvestments) categoryForInvestments = addCategory(INVESTMENT_CATEGORY, '#c79d8b').id
    const linkedTo = new Map<string, string>()
    const groups = new Map<string, ReviewRow[]>()
    for (const r of invRows) {
      const k = `${r.investment!.type}|${r.investment!.name}`
      groups.set(k, [...(groups.get(k) ?? []), r])
    }
    for (const rows of groups.values()) {
      const { type, name } = rows[0].investment!
      const applied = rows.filter((r) => r.type === 'despesa').reduce((sum, r) => sum + r.cents, 0)
      const redeemed = rows.filter((r) => r.type === 'receita').reduce((sum, r) => sum + r.cents, 0)
      const lastDate = rows.map((r) => r.date).toSorted().at(-1)!
      const existing = db.investments.find((i) => i.ownerId === me && !i.soldDate && i.type === type && normalizeText(i.name) === normalizeText(name))
      let id = existing?.id
      if (existing) {
        updateInvestment(existing.id, {
          invested: Math.max(0, (existing.invested ?? existing.balance) + applied - redeemed),
          balance: Math.max(0, existing.balance + applied - redeemed),
          balanceDate: lastDate > existing.balanceDate ? lastDate : existing.balanceDate,
        })
      } else if (applied > 0) {
        const net = Math.max(0, applied - redeemed)
        id = addInvestment({ ownerId: me, name, type, institution: account?.name ?? '', invested: net, balance: net, balanceDate: lastDate }).id
      }
      // Resgate sem investimento cadastrado: entra só como receita, sem ligação.
      if (id) for (const r of rows) linkedTo.set(r.key, id)
    }

    addTransactions(
      selected.map((r) => ({
        type: r.type,
        amount: r.cents,
        date: r.date,
        description: r.description,
        categoryId: r.asInvestment && categoryForInvestments ? categoryForInvestments : r.categoryId,
        investmentId: r.asInvestment ? linkedTo.get(r.key) : undefined,
        accountId,
        ownerId: me,
        source: step.source,
        fitId: r.fitId,
        importKey: r.importKey,
        recurringId: r.recurringId,
      })),
    )
    if (step.bankBalance) updateAccount(accountId, { bankBalance: step.bankBalance })
    toast.success(
      `${selected.length} ${selected.length === 1 ? 'lançamento importado' : 'lançamentos importados'}` +
        (investmentCount ? `, ${investmentCount} em Investimentos` : ''),
    )
    onDone()
  }

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Revisar importação · {account?.name}</DialogTitle>
        <DialogDescription>
          {counts.novo} novos
          {counts.duplicado ? `, ${counts.duplicado} possíveis duplicados` : ''}
          {counts.importado ? `, ${counts.importado} já importados (ignorados)` : ''}
          {step.skipped ? `, ${step.skipped} linhas sem data ou valor` : ''}
          {investmentCount ? `, ${investmentCount} ${investmentCount === 1 ? 'investimento reconhecido' : 'investimentos reconhecidos'}` : ''}. Ajuste as categorias e
          escolha o que entra.
        </DialogDescription>
      </DialogHeader>

      {step.bankBalance ? (
        <Alert>
          <AlertTitle>Saldo informado pelo banco</AlertTitle>
          <AlertDescription>
            {formatBRL(step.bankBalance.value)} em {dayMonth(step.bankBalance.date)}. Depois de importar, o app mostrará {formatBRL(after)}
            {after !== step.bankBalance.value ? ` (diferença de ${formatBRL(step.bankBalance.value - after)}, ajustável em Gastos)` : ' — tudo bate'}.
          </AlertDescription>
        </Alert>
      ) : null}

      <ul className="flex flex-col divide-y divide-border rounded-lg ring-1 ring-border">
        {rows.map((r) => (
          <li key={r.key} className={cn('flex flex-col gap-2 p-3 sm:flex-row sm:items-center', r.status === 'importado' && 'opacity-50')}>
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <Checkbox
                className="mt-0.5"
                checked={r.include}
                disabled={r.status === 'importado'}
                onCheckedChange={(c) => patch(r.key, { include: c === true })}
                aria-label={`Importar ${r.description}`}
              />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-sm">{r.description}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-muted-foreground">{dayMonth(r.date)}</span>
                  {r.status !== 'novo' ? (
                    <Badge variant={r.status === 'duplicado' ? 'destructive' : 'outline'}>{STATUS_LABEL[r.status]}</Badge>
                  ) : null}
                  {r.duplicateOf ? (
                    <span className="text-[11px] text-muted-foreground">igual a “{r.duplicateOf.description}” em {dayMonth(r.duplicateOf.date)}</span>
                  ) : null}
                  {r.recurringName && r.status !== 'importado' ? (
                    <Button
                      variant={r.recurringId ? 'secondary' : 'ghost'}
                      size="xs"
                      aria-pressed={!!r.recurringId}
                      onClick={() =>
                        patch(r.key, { recurringId: r.recurringId ? undefined : step.rows.find((o) => o.key === r.key)?.recurringId })
                      }
                    >
                      <Link2 data-icon="inline-start" />
                      {r.recurringId ? `Quita ${r.recurringName}` : `Vincular a ${r.recurringName}`}
                    </Button>
                  ) : null}
                  {r.investment && r.status !== 'importado' ? (
                    <Button variant={r.asInvestment ? 'secondary' : 'ghost'} size="xs" aria-pressed={r.asInvestment} onClick={() => toggleInvestment(r)}>
                      <TrendingUp data-icon="inline-start" />
                      {r.asInvestment ? `${r.type === 'despesa' ? 'Aplicação' : 'Resgate'} · ${r.investment.name}` : `Marcar como investimento (${r.investment.name})`}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 pl-7 sm:pl-0">
              {r.asInvestment ? (
                <span className="w-40 truncate text-sm text-muted-foreground">{INVESTMENT_CATEGORY}</span>
              ) : (
                <SimpleSelect
                  aria-label="Categoria"
                  className="w-40"
                  value={r.categoryId}
                  onChange={(v) => patch(r.key, { categoryId: v })}
                  options={categoryOptions}
                  disabled={r.status === 'importado'}
                />
              )}
              <span className={cn('w-28 text-right text-sm tabular-nums', r.type === 'receita' ? 'text-pos' : 'text-neg')}>
                {r.type === 'receita' ? '+' : '−'} {formatBRL(r.cents)}
              </span>
            </div>
          </li>
        ))}
      </ul>

      <DialogFooter>
        <Button variant="outline" onClick={onBack}>
          Trocar arquivo
        </Button>
        <Button onClick={confirm} disabled={selected.length === 0}>
          Importar {selected.length} {selected.length === 1 ? 'lançamento' : 'lançamentos'}
        </Button>
      </DialogFooter>
    </div>
  )
}

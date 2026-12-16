import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Link } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { addTransaction, deleteTransaction, updateTransaction } from '@/data/actions'
import { useDB } from '@/data/store'
import type { TxType } from '@/data/types'
import { QuickEntryContext, type OpenOptions } from './quick-entry-context'
import { useMe } from '@/hooks/session-context'
import { suggestCategory } from '@/lib/finance'
import { centsToInput, dueDate, parseBRL, todayISO } from '@/lib/format'
import { MoneyInput } from './money-input'
import { SimpleSelect } from './simple-select'


export function QuickEntryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; opts: OpenOptions; key: number }>({ open: false, opts: {}, key: 0 })
  const open = useCallback((opts: OpenOptions = {}) => setState((s) => ({ open: true, opts, key: s.key + 1 })), [])
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), [])

  return (
    <QuickEntryContext value={open}>
      {children}
      <Dialog open={state.open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          <EntryForm key={state.key} opts={state.opts} onDone={close} />
        </DialogContent>
      </Dialog>
    </QuickEntryContext>
  )
}

function EntryForm({ opts, onDone }: { opts: OpenOptions; onDone: () => void }) {
  const db = useDB()
  const { me } = useMe()
  const editing = opts.transaction
  const rec = opts.recurring
  const readOnly = !!editing && editing.ownerId !== me

  const myAccounts = useMemo(() => db.accounts.filter((a) => a.ownerId === me), [db.accounts, me])
  const accountOptions = useMemo(
    () => (readOnly ? db.accounts : myAccounts).map((a) => ({ value: a.id, label: a.name })),
    [readOnly, db.accounts, myAccounts],
  )
  const categoryOptions = useMemo(() => db.categories.map((c) => ({ value: c.id, label: c.name })), [db.categories])

  const today = todayISO()
  const recDate = rec && opts.month ? dueDate(opts.month, rec.day) : undefined
  const [type, setType] = useState<TxType>(editing?.type ?? rec?.type ?? 'despesa')
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amount) : rec ? centsToInput(rec.amount) : '')
  const [description, setDescription] = useState(editing?.description ?? rec?.name ?? '')
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? rec?.categoryId ?? '')
  const [categoryTouched, setCategoryTouched] = useState(!!editing || !!rec)
  const [accountId, setAccountId] = useState(editing?.accountId ?? rec?.accountId ?? myAccounts[0]?.id ?? '')
  const [date, setDate] = useState(editing?.date ?? (recDate && recDate < today ? recDate : today))
  const [linkRec, setLinkRec] = useState(!!rec)
  const [error, setError] = useState<string | null>(null)

  if (!editing && myAccounts.length === 0) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Novo lançamento</DialogTitle>
          <DialogDescription>Para lançar, crie primeiro uma conta sua.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Link to="/contas" onClick={onDone} className={buttonVariants()}>
            Ir para Gastos
          </Link>
        </DialogFooter>
      </>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const cents = parseBRL(amount)
    if (cents === null || cents === 0) return setError('Informe um valor maior que zero.')
    if (!description.trim()) return setError('Descreva o lançamento.')
    if (!categoryId) return setError('Escolha uma categoria.')
    if (!accountId) return setError('Escolha uma conta.')
    const data = {
      type,
      amount: Math.abs(cents),
      description: description.trim(),
      categoryId,
      accountId,
      date,
    }
    if (editing) {
      updateTransaction(editing.id, data)
      toast.success('Alterações salvas')
    } else {
      addTransaction({ ...data, ownerId: me, recurringId: rec && linkRec ? rec.id : undefined })
      toast.success(type === 'receita' ? 'Receita adicionada' : 'Despesa adicionada')
    }
    onDone()
  }

  const title = editing ? (readOnly ? 'Lançamento' : 'Editar lançamento') : rec ? `Lançar ${rec.name}` : 'Novo lançamento'

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {readOnly
            ? 'Só quem lançou pode editar.'
            : editing
              ? 'Altere os campos e salve.'
              : 'Entra na conta escolhida.'}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup>
        <ToggleGroup
          aria-label="Tipo"
          variant="outline"
          spacing={0}
          value={[type]}
          onValueChange={(v: string[]) => v[0] && setType(v[0] as TxType)}
          disabled={readOnly}
          className="w-full *:flex-1"
        >
          <ToggleGroupItem value="despesa">Despesa</ToggleGroupItem>
          <ToggleGroupItem value="receita">Receita</ToggleGroupItem>
        </ToggleGroup>

        <Field data-invalid={!!error && !parseBRL(amount)}>
          <FieldLabel htmlFor="qe-amount">Valor (R$)</FieldLabel>
          <MoneyInput
            id="qe-amount"
            autoFocus={!editing}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={readOnly}
            className="h-12 font-mono text-2xl tabular-nums md:text-2xl"
            aria-invalid={!!error && !parseBRL(amount)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="qe-desc">Descrição</FieldLabel>
          <Input
            id="qe-desc"
            value={description}
            placeholder="Ex.: Mercado, iFood, Salário"
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => {
              if (categoryTouched) return
              const s = suggestCategory(db, description)
              if (s) setCategoryId(s)
            }}
            disabled={readOnly}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="qe-cat">Categoria</FieldLabel>
            <SimpleSelect
              id="qe-cat"
              value={categoryId}
              onChange={(v) => {
                setCategoryId(v)
                setCategoryTouched(true)
              }}
              options={categoryOptions}
              placeholder="Escolha"
              disabled={readOnly}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="qe-acc">Conta</FieldLabel>
            <SimpleSelect
              id="qe-acc"
              value={accountId}
              onChange={setAccountId}
              options={accountOptions}
              placeholder="Escolha"
              disabled={readOnly}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="qe-date">Data</FieldLabel>
          <Input id="qe-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={readOnly} required />
        </Field>

        {rec && !editing ? (
          <Field orientation="horizontal">
            <Checkbox id="qe-link" checked={linkRec} onCheckedChange={(c) => setLinkRec(c === true)} />
            <FieldLabel htmlFor="qe-link" className="font-normal">
              Marcar {rec.name} como pago neste mês
            </FieldLabel>
          </Field>
        ) : null}

        {error ? <FieldError>{error}</FieldError> : null}
        {editing?.source && editing.source !== 'manual' ? (
          <FieldDescription>
            {editing.source === 'openfinance' ? 'Veio do Open Finance.' : `Importado de extrato ${editing.source.toUpperCase()}.`}
          </FieldDescription>
        ) : null}
      </FieldGroup>

      <DialogFooter>
        {editing && !readOnly ? (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => {
              deleteTransaction(editing.id)
              toast.success('Lançamento excluído')
              onDone()
            }}
          >
            Excluir
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onDone}>
          {readOnly ? 'Fechar' : 'Cancelar'}
        </Button>
        {readOnly ? null : <Button type="submit">{editing ? 'Salvar alterações' : 'Adicionar lançamento'}</Button>}
      </DialogFooter>
    </form>
  )
}

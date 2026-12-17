import { useState, type FormEvent } from 'react'
import { Check, Link2, Pencil, Plus, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { useQuickEntry } from '@/components/forms/quick-entry-context'
import { MoneyInput } from '@/components/forms/money-input'
import { SimpleSelect } from '@/components/forms/simple-select'
import { TabPage } from '@/components/shell/tab-page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  addRecurring,
  deleteRecurring,
  linkRecurring,
  updateRecurring,
} from '@/data/actions'
import { useDB } from '@/data/store'
import type { Recurring, TxType } from '@/data/types'
import { useMe } from '@/hooks/session-context'
import { monthTransactions, recurringChecklist, type ChecklistItem } from '@/lib/finance'
import { centsToInput, dayMonth, formatBRL, monthLabel, parseBRL } from '@/lib/format'
import { cn } from '@/lib/utils'


type DialogState = { kind: 'recurring'; recurring?: Recurring } | { kind: 'link'; item: ChecklistItem } | null

export default function RecurringsPage() {
  const db = useDB()
  const { me, month } = useMe()
  const [dialog, setDialog] = useState<DialogState>(null)

  const checklist = recurringChecklist(db, month, me)
  const paid = checklist.filter((c) => c.paidBy).length
  const total = checklist.reduce((s, c) => s + c.recurring.amount, 0)

  return (
    <TabPage
      title="Recorrentes"
      description={`${monthLabel(month)} · ${paid} de ${checklist.length} confirmados`}
      actions={
        <Button onClick={() => setDialog({ kind: 'recurring' })}>
          <Plus data-icon="inline-start" />
          Novo recorrente
        </Button>
      }
    >
      <section aria-labelledby="checklist" className="flex flex-col gap-4">
        <h2 id="checklist" className="hud text-[10px]">
          Checklist do mês · {formatBRL(total)} previstos
        </h2>
        <Card size="sm" className="py-1">
          {checklist.length === 0 ? (
            <CardContent>
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>Nenhum recorrente</EmptyTitle>
                  <EmptyDescription>Cadastre contas fixas como aluguel e internet para acompanhar mês a mês.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => setDialog({ kind: 'recurring' })}>Criar recorrente</Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {checklist.map((item) => (
                <ChecklistRow
                  key={item.recurring.id}
                  item={item}
                  month={month}
                  onEdit={() => setDialog({ kind: 'recurring', recurring: item.recurring })}
                  onLink={() => setDialog({ kind: 'link', item })}
                />
              ))}
            </ul>
          )}
        </Card>
        <p className="text-xs text-muted-foreground">
          Cada item fica pendente até aparecer o lançamento correspondente. Sugerimos pela mesma conta, valor até 10% diferente, data perto do
          vencimento e descrição parecida — você confirma.
        </p>
      </section>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {dialog?.kind === 'recurring' ? <RecurringForm recurring={dialog.recurring} onDone={() => setDialog(null)} /> : null}
          {dialog?.kind === 'link' ? <LinkForm item={dialog.item} month={month} onDone={() => setDialog(null)} /> : null}
        </DialogContent>
      </Dialog>
    </TabPage>
  )
}

function ChecklistRow({
  item,
  month,
  onEdit,
  onLink,
}: {
  item: ChecklistItem
  month: string
  onEdit: () => void
  onLink: () => void
}) {
  const db = useDB()
  const { me } = useMe()
  const openEntry = useQuickEntry()
  const { recurring: r, paidBy, suggestion, due } = item
  const isMine = r.ownerId === me
  const account = db.accounts.find((a) => a.id === r.accountId)

  return (
    <li className="flex flex-col gap-2 px-3 py-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn('grid size-4 shrink-0 place-items-center rounded-[4px] border border-line-strong', paidBy && 'border-signal bg-signal text-primary-foreground')}
        >
          {paidBy ? <Check className="size-3" strokeWidth={3} /> : null}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm">
            {r.name} <span className="sr-only">{paidBy ? '(pago)' : '(pendente)'}</span>
          </span>
          <span className="truncate text-xs text-muted-foreground">
            vence {dayMonth(due)} · {account?.name}
          </span>
        </div>
        <span className="text-sm tabular-nums">{formatBRL(r.amount)}</span>
        {isMine ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Editar recorrente ${r.name}`} onClick={onEdit}>
            <Pencil />
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-7 text-xs">
        {paidBy ? (
          <>
            <span className="text-muted-foreground">
              Pago em {dayMonth(paidBy.date)} · “{paidBy.description}” {formatBRL(paidBy.amount)}
            </span>
            {isMine ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  linkRecurring(paidBy.id, undefined)
                  toast.success(`${r.name} voltou a pendente`)
                }}
              >
                <Unlink data-icon="inline-start" />
                Desvincular
              </Button>
            ) : null}
          </>
        ) : suggestion ? (
          <>
            <Badge variant="secondary">Parece ser</Badge>
            <span>
              “{suggestion.description}” {formatBRL(suggestion.amount)} em {dayMonth(suggestion.date)}
            </span>
            {isMine ? (
              <>
                <Button
                  size="xs"
                  onClick={() => {
                    linkRecurring(suggestion.id, r.id)
                    toast.success(`${r.name} marcado como pago`)
                  }}
                >
                  Confirmar
                </Button>
                <Button variant="ghost" size="xs" onClick={onLink}>
                  Escolher outro
                </Button>
              </>
            ) : null}
          </>
        ) : (
          <>
            <span className="text-muted-foreground">Pendente</span>
            {isMine ? (
              <>
                <Button variant="ghost" size="xs" onClick={onLink}>
                  <Link2 data-icon="inline-start" />
                  Vincular lançamento
                </Button>
                <Button variant="secondary" size="xs" onClick={() => openEntry({ recurring: r, month })}>
                  Lançar agora
                </Button>
              </>
            ) : null}
          </>
        )}
      </div>
    </li>
  )
}

function LinkForm({ item, month, onDone }: { item: ChecklistItem; month: string; onDone: () => void }) {
  const db = useDB()
  const candidates = monthTransactions(db.transactions, month)
    .filter((t) => t.accountId === item.recurring.accountId && t.type === item.recurring.type && !t.recurringId)
    .toSorted((a, b) => Math.abs(a.amount - item.recurring.amount) - Math.abs(b.amount - item.recurring.amount))
  const [txId, setTxId] = useState(item.suggestion?.id ?? '')

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Vincular {item.recurring.name}</DialogTitle>
        <DialogDescription>Escolha o lançamento de {monthLabel(month)} que quita este recorrente.</DialogDescription>
      </DialogHeader>
      {candidates.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum lançamento livre nesta conta em {monthLabel(month)}.</p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto" role="radiogroup" aria-label="Lançamentos">
          {candidates.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                role="radio"
                aria-checked={txId === t.id}
                onClick={() => setTxId(t.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ring-1 ring-transparent hover:bg-foreground/5 focus-visible:ring-ring focus-visible:outline-none',
                  txId === t.id && 'bg-accent ring-signal/50',
                )}
              >
                <span className="font-mono text-xs text-muted-foreground">{dayMonth(t.date)}</span>
                <span className="flex-1 truncate">{t.description}</span>
                <span className="tabular-nums">{formatBRL(t.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button
          disabled={!txId}
          onClick={() => {
            linkRecurring(txId, item.recurring.id)
            toast.success(`${item.recurring.name} marcado como pago`)
            onDone()
          }}
        >
          Vincular
        </Button>
      </DialogFooter>
    </div>
  )
}

function RecurringForm({ recurring, onDone }: { recurring?: Recurring; onDone: () => void }) {
  const db = useDB()
  const { me } = useMe()
  const myAccounts = db.accounts.filter((a) => a.ownerId === me)
  const [name, setName] = useState(recurring?.name ?? '')
  const [type, setType] = useState<TxType>(recurring?.type ?? 'despesa')
  const [amount, setAmount] = useState(recurring ? centsToInput(recurring.amount) : '')
  const [day, setDay] = useState(String(recurring?.day ?? 5))
  const [accountId, setAccountId] = useState(recurring?.accountId ?? myAccounts[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState(recurring?.categoryId ?? db.categories[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const cents = parseBRL(amount)
    const d = Number(day)
    if (!name.trim()) return setError('Dê um nome ao recorrente.')
    if (!cents || cents <= 0) return setError('Informe o valor.')
    if (!Number.isInteger(d) || d < 1 || d > 31) return setError('O dia deve ser de 1 a 31.')
    if (!accountId) return setError('Escolha a conta.')
    const data = { name: name.trim(), type, amount: cents, day: d, accountId, categoryId }
    if (recurring) {
      updateRecurring(recurring.id, data)
      toast.success('Recorrente atualizado')
    } else {
      addRecurring({ ...data, ownerId: me })
      toast.success(`${name.trim()} entrou no checklist mensal`)
    }
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{recurring ? 'Editar recorrente' : 'Novo recorrente'}</DialogTitle>
        <DialogDescription>Vira um item do checklist todo mês, pendente até aparecer o lançamento.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="rec-name">Nome</FieldLabel>
          <Input id="rec-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Aluguel" autoFocus />
        </Field>
        <ToggleGroup
          aria-label="Tipo"
          variant="outline"
          spacing={0}
          value={[type]}
          onValueChange={(v: string[]) => v[0] && setType(v[0] as TxType)}
          className="w-full *:flex-1"
        >
          <ToggleGroupItem value="despesa">Despesa</ToggleGroupItem>
          <ToggleGroupItem value="receita">Receita</ToggleGroupItem>
        </ToggleGroup>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="rec-amount">Valor (R$)</FieldLabel>
            <MoneyInput id="rec-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="rec-day">Dia do vencimento</FieldLabel>
            <Input id="rec-day" type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="rec-acc">Conta</FieldLabel>
            <SimpleSelect id="rec-acc" value={accountId} onChange={setAccountId} options={myAccounts.map((a) => ({ value: a.id, label: a.name }))} placeholder="Escolha" />
          </Field>
          <Field>
            <FieldLabel htmlFor="rec-cat">Categoria</FieldLabel>
            <SimpleSelect id="rec-cat" value={categoryId} onChange={setCategoryId} options={db.categories.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        {recurring ? (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => {
              deleteRecurring(recurring.id)
              toast.success(`${recurring.name} saiu do checklist`)
              onDone()
            }}
          >
            Excluir
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{recurring ? 'Salvar alterações' : 'Criar recorrente'}</Button>
      </DialogFooter>
    </form>
  )
}

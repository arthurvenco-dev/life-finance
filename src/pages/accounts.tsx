import { useState, type FormEvent } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { MoneyInput } from '@/components/forms/money-input'
import { TabPage } from '@/components/shell/tab-page'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  addAccount,
  deleteAccount,
  updateAccount,
} from '@/data/actions'
import { useDB } from '@/data/store'
import type { Account } from '@/data/types'
import { useMe } from '@/hooks/session-context'
import { accountBalance, accountBalanceAt, mine } from '@/lib/finance'
import { centsToInput, dayMonth, formatBRL, parseBRL } from '@/lib/format'
import { cn } from '@/lib/utils'


type DialogState = { account?: Account } | null

export default function AccountsPage() {
  const db = useDB()
  const { me } = useMe()
  const [dialog, setDialog] = useState<DialogState>(null)

  const accounts = mine(db.accounts, me)
  const total = accounts.reduce((s, a) => s + accountBalance(a, db), 0)

  return (
    <TabPage
      title="Gastos"
      description={`Saldo total ${formatBRL(total)}`}
      actions={
        <Button onClick={() => setDialog({})}>
          <Plus data-icon="inline-start" />
          Nova conta
        </Button>
      }
    >
      <section aria-labelledby="saldos" className="flex flex-col gap-4">
        <h2 id="saldos" className="hud text-[10px]">
          Saldos por conta
        </h2>
        {accounts.length === 0 ? (
          <Card>
            <CardContent>
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>Nenhuma conta ainda</EmptyTitle>
                  <EmptyDescription>Cadastre suas contas para lançar e importar extratos.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button onClick={() => setDialog({})}>Criar conta</Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {accounts.map((a) => (
              <AccountCard key={a.id} account={a} editable onEdit={() => setDialog({ account: a })} />
            ))}
          </div>
        )}
      </section>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {dialog ? <AccountForm account={dialog.account} onDone={() => setDialog(null)} /> : null}
        </DialogContent>
      </Dialog>
    </TabPage>
  )
}

function AccountCard({ account, editable, onEdit }: { account: Account; editable: boolean; onEdit: () => void }) {
  const db = useDB()
  const balance = accountBalance(account, db)
  const bank = account.bankBalance
  // compara com o saldo do app no mesmo dia que o banco informou (lançamentos depois disso não contam)
  const diff = bank ? bank.value - accountBalanceAt(account, db, bank.date) : 0
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{account.name}</CardTitle>
        <CardDescription>saldo inicial {formatBRL(account.initialBalance)}</CardDescription>
        {editable ? (
          <CardAction>
            <Button variant="ghost" size="icon-sm" aria-label={`Editar ${account.name}`} onClick={onEdit}>
              <Pencil />
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <span className={cn('figure text-3xl', balance < 0 && 'text-neg')}>{formatBRL(balance)}</span>
        {bank ? (
          diff === 0 ? (
            <span className="text-xs text-pos">Confere com o banco em {dayMonth(bank.date)}</span>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">
                Banco: {formatBRL(bank.value)} em {dayMonth(bank.date)} · diferença{' '}
                <span className="text-signal tabular-nums">{formatBRL(diff)}</span>
              </span>
              {editable ? (
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    updateAccount(account.id, { initialBalance: account.initialBalance + diff })
                    toast.success(`Saldo inicial de ${account.name} ajustado em ${formatBRL(diff)}`)
                  }}
                >
                  Ajustar saldo inicial
                </Button>
              ) : null}
            </div>
          )
        ) : null}
      </CardContent>
    </Card>
  )
}

function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const { me } = useMe()
  const [name, setName] = useState(account?.name ?? '')
  const [initial, setInitial] = useState(account ? centsToInput(account.initialBalance) : '')
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Dê um nome à conta.')
    const cents = initial.trim() ? parseBRL(initial) : 0
    if (cents === null) return setError('Saldo inicial inválido.')
    if (account) {
      updateAccount(account.id, { name: name.trim(), initialBalance: cents })
      toast.success('Conta atualizada')
    } else {
      addAccount({ name: name.trim(), initialBalance: cents, ownerId: me })
      toast.success(`Conta ${name.trim()} criada`)
    }
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{account ? 'Editar conta' : 'Nova conta'}</DialogTitle>
        <DialogDescription>Contas são individuais. O saldo é o inicial mais receitas menos despesas.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="acc-name">Nome</FieldLabel>
          <Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank" autoFocus />
        </Field>
        <Field>
          <FieldLabel htmlFor="acc-initial">Saldo inicial (R$)</FieldLabel>
          <MoneyInput id="acc-initial" value={initial} onChange={(e) => setInitial(e.target.value)} />
          <FieldDescription>Use valor negativo se a conta começou no vermelho.</FieldDescription>
        </Field>
        {error ? <FieldError>{error}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        {account ? (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => {
              if (!confirmDelete) return setConfirmDelete(true)
              deleteAccount(account.id)
              toast.success(`Conta ${account.name} excluída`)
              onDone()
            }}
          >
            {confirmDelete ? 'Excluir conta e lançamentos' : 'Excluir conta'}
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{account ? 'Salvar alterações' : 'Criar conta'}</Button>
      </DialogFooter>
    </form>
  )
}


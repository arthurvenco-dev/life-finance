import { useMemo, useState, type FormEvent } from 'react'
import { Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { MoneyInput } from '@/components/forms/money-input'
import { SimpleSelect } from '@/components/forms/simple-select'
import { TabPage } from '@/components/shell/tab-page'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { addContribution, addGoal, deleteContribution, deleteGoal, updateGoal } from '@/data/actions'
import { useDB } from '@/data/store'
import type { Goal } from '@/data/types'
import { useMe } from '@/hooks/session-context'
import { goalProgress, mine } from '@/lib/finance'
import { centsToInput, dayMonth, formatBRL, monthLabel, parseBRL, percent, todayISO } from '@/lib/format'

type DialogState = { kind: 'goal'; goal?: Goal } | { kind: 'contribution'; goal: Goal } | null

export default function GoalsPage() {
  const db = useDB()
  const { me } = useMe()
  const [dialog, setDialog] = useState<DialogState>(null)
  const goals = useMemo(() => mine(db.goals, me), [db.goals, me])
  const accounts = useMemo(() => new Map(db.accounts.map((a) => [a.id, a])), [db.accounts])

  return (
    <TabPage
      title="Metas"
      description="Progresso pelos aportes registrados."
      actions={
        <Button onClick={() => setDialog({ kind: 'goal' })}>
          <Plus data-icon="inline-start" />
          Nova meta
        </Button>
      }
    >
      {goals.length === 0 ? (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Nenhuma meta ainda</EmptyTitle>
                <EmptyDescription>Crie uma meta e registre aportes conforme guardar.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => setDialog({ kind: 'goal' })}>Criar meta</Button>
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((goal) => {
            const { saved } = goalProgress(goal, db)
            const pct = percent(saved, goal.target)
            const recent = db.contributions
              .filter((c) => c.goalId === goal.id)
              .toSorted((a, b) => b.date.localeCompare(a.date))
              .slice(0, 3)
            const remaining = Math.max(0, goal.target - saved)
            const monthsLeft = goal.deadline ? monthsUntil(goal.deadline) : null
            return (
              <Card key={goal.id}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {goal.name}
                  </CardTitle>
                  <CardDescription>
                    {formatBRL(saved)} de {formatBRL(goal.target)}
                    {goal.deadline ? ` · até ${monthLabel(goal.deadline.slice(0, 7))}` : ''}
                  </CardDescription>
                  <CardAction>
                    <Button variant="ghost" size="icon-sm" aria-label={`Editar ${goal.name}`} onClick={() => setDialog({ kind: 'goal', goal })}>
                      <Pencil />
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="figure text-3xl">{pct}%</span>
                      <span className="text-xs text-muted-foreground">
                        {remaining === 0
                          ? 'meta atingida'
                          : monthsLeft && monthsLeft > 0
                            ? `faltam ${formatBRL(remaining)} · ${formatBRL(Math.ceil(remaining / monthsLeft))}/mês`
                            : `faltam ${formatBRL(remaining)}`}
                      </span>
                    </div>
                    <Progress value={pct} aria-label={`${goal.name}: ${pct}%`} />
                  </div>

                  {recent.length ? (
                    <ul className="flex flex-col text-xs">
                      {recent.map((c) => (
                        <li key={c.id} className="flex items-center gap-2 py-1">
                          <span className="font-mono text-muted-foreground">{dayMonth(c.date)}</span>
                          <span className="flex-1 truncate">
                            {accounts.get(c.accountId)?.name ?? 'conta removida'}
                          </span>
                          <span className="tabular-nums">{formatBRL(c.amount)}</span>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Excluir aporte"
                            onClick={() => {
                              deleteContribution(c.id)
                              toast.success('Aporte excluído')
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </CardContent>
                <CardFooter>
                  <Button variant="secondary" className="w-full" onClick={() => setDialog({ kind: 'contribution', goal })}>
                    <PiggyBank data-icon="inline-start" />
                    Registrar aporte
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          {dialog?.kind === 'goal' ? <GoalForm goal={dialog.goal} onDone={() => setDialog(null)} /> : null}
          {dialog?.kind === 'contribution' ? <ContributionForm goal={dialog.goal} onDone={() => setDialog(null)} /> : null}
        </DialogContent>
      </Dialog>
    </TabPage>
  )
}

function monthsUntil(deadline: string) {
  const now = new Date()
  const [y, m] = deadline.split('-').map(Number)
  return (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth())
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const { me } = useMe()
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? centsToInput(goal.target) : '')
  const [deadline, setDeadline] = useState(goal?.deadline?.slice(0, 7) ?? '')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const cents = parseBRL(target)
    if (!name.trim()) return setError('Dê um nome à meta.')
    if (!cents || cents <= 0) return setError('Informe o valor da meta.')
    const data = { name: name.trim(), target: cents, deadline: deadline ? `${deadline}-01` : undefined }
    if (goal) {
      updateGoal(goal.id, data)
      toast.success('Meta atualizada')
    } else {
      addGoal({ ...data, ownerId: me })
      toast.success('Meta criada')
    }
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{goal ? 'Editar meta' : 'Nova meta'}</DialogTitle>
        <DialogDescription>Defina o valor e, se quiser, um prazo.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="goal-name">Nome</FieldLabel>
          <Input id="goal-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Viagem" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="goal-target">Valor (R$)</FieldLabel>
            <MoneyInput id="goal-target" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="goal-deadline">Prazo (opcional)</FieldLabel>
            <Input id="goal-deadline" type="month" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        {goal ? (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            onClick={() => {
              deleteGoal(goal.id)
              toast.success('Meta excluída')
              onDone()
            }}
          >
            Excluir meta
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{goal ? 'Salvar alterações' : 'Criar meta'}</Button>
      </DialogFooter>
    </form>
  )
}

function ContributionForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const db = useDB()
  const { me } = useMe()
  const myAccounts = db.accounts.filter((a) => a.ownerId === me)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [accountId, setAccountId] = useState(myAccounts[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const cents = parseBRL(amount)
    if (!cents || cents <= 0) return setError('Informe quanto você guardou.')
    if (!accountId) return setError('Escolha de qual conta saiu o dinheiro.')
    addContribution({ goalId: goal.id, amount: cents, date, accountId, ownerId: me })
    toast.success(`Aporte de ${formatBRL(cents)} em ${goal.name}`)
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Aporte em {goal.name}</DialogTitle>
        <DialogDescription>Registre quanto você guardou e de qual conta saiu.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="ap-amount">Valor (R$)</FieldLabel>
          <MoneyInput id="ap-amount" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus className="h-12 font-mono text-2xl md:text-2xl" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="ap-acc">Conta</FieldLabel>
            <SimpleSelect id="ap-acc" value={accountId} onChange={setAccountId} options={myAccounts.map((a) => ({ value: a.id, label: a.name }))} placeholder="Escolha" />
          </Field>
          <Field>
            <FieldLabel htmlFor="ap-date">Data</FieldLabel>
            <Input id="ap-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">Registrar aporte</Button>
      </DialogFooter>
    </form>
  )
}

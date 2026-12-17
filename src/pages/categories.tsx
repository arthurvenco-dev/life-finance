import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { SimpleSelect } from '@/components/forms/simple-select'
import { TabPage } from '@/components/shell/tab-page'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldLabel } from '@/components/ui/field'
import { MoneyInput } from '@/components/forms/money-input'
import { Input } from '@/components/ui/input'
import { addCategory, deleteCategory, deleteRule, updateCategory, updateRule } from '@/data/actions'
import { useDB } from '@/data/store'
import { centsToInput, formatBRL, monoColor, parseBRL } from '@/lib/format'

/** Tons para categorias novas (o app mostra tudo em tons do tema). */
const PALETTE = ['#ffffff', '#e2e1dd', '#c4c3bf', '#a6a5a1', '#8d8c88', '#73726f', '#5f5e5b', '#4a4947', '#3a3937']

export default function CategoriesPage() {
  const db = useDB()
  const [name, setName] = useState('')
  const fallback = db.categories.find((c) => c.name === 'Outros') ?? db.categories[0]

  const usage = new Map<string, number>()
  for (const t of db.transactions) usage.set(t.categoryId, (usage.get(t.categoryId) ?? 0) + 1)
  const options = db.categories.map((c) => ({ value: c.id, label: c.name }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    if (db.categories.some((c) => c.name.toLowerCase() === n.toLowerCase())) {
      toast.error(`Já existe a categoria ${n}`)
      return
    }
    addCategory(n, PALETTE[db.categories.length % PALETTE.length])
    setName('')
    toast.success(`Categoria ${n} criada`)
  }

  return (
    <TabPage title="Categorias" description={`${db.categories.length} categorias · ${db.rules.length} regras aprendidas`}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="lista" className="flex flex-col gap-4">
          <h2 id="lista" className="hud text-[10px]">
            Suas categorias
          </h2>
          <Card size="sm">
            <CardContent className="flex flex-col gap-4">
              <form onSubmit={submit}>
                <Field>
                  <FieldLabel htmlFor="cat-new">Nova categoria</FieldLabel>
                  <div className="flex gap-2">
                    <Input id="cat-new" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Pets" />
                    <Button type="submit" disabled={!name.trim()}>
                      Criar
                    </Button>
                  </div>
                </Field>
              </form>
              <ul className="flex flex-col gap-1">
                {db.categories.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <span aria-hidden className="size-3 shrink-0 rounded-full ring-1 ring-foreground/20" style={{ background: monoColor(c.color) }} />
                    <Input
                      aria-label={`Nome da categoria ${c.name}`}
                      defaultValue={c.name}
                      onBlur={(e) => {
                        const v = e.target.value.trim()
                        if (v && v !== c.name) updateCategory(c.id, { name: v })
                      }}
                      className="border-transparent bg-transparent dark:bg-transparent"
                    />
                    <MoneyInput
                      key={c.budget ?? 'sem'}
                      aria-label={`Limite por mês de ${c.name}`}
                      title="Limite de gastos por mês (vazio = sem limite)"
                      placeholder="limite"
                      defaultValue={c.budget ? centsToInput(c.budget) : ''}
                      onBlur={(e) => {
                        const raw = e.target.value.trim()
                        const cents = raw ? parseBRL(raw) : undefined
                        if (cents === null || (cents !== undefined && cents <= 0)) {
                          toast.error('Limite inválido')
                          e.target.value = c.budget ? centsToInput(c.budget) : ''
                          return
                        }
                        if (cents === c.budget) return
                        updateCategory(c.id, { budget: cents })
                        toast.success(cents ? `Limite de ${c.name}: ${formatBRL(cents)} por mês` : `${c.name} sem limite`)
                      }}
                      className="w-24 shrink-0 text-right"
                    />
                    <span className="w-14 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{usage.get(c.id) ?? 0} lanç.</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Excluir ${c.name}`}
                      disabled={!fallback || c.id === fallback.id}
                      onClick={() => {
                        deleteCategory(c.id, fallback.id)
                        toast.success(`${c.name} excluída; lançamentos foram para ${fallback.name}`)
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                O valor ao lado do nome é o limite de gastos por mês (deixe vazio para não ter limite). Ao excluir, os lançamentos da categoria passam para{' '}
                {fallback?.name}.
              </p>
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="regras" className="flex flex-col gap-4">
          <h2 id="regras" className="hud text-[10px]">
            Regras aprendidas
          </h2>
          <Card size="sm">
            <CardContent>
              {db.rules.length === 0 ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>Nenhuma regra ainda</EmptyTitle>
                    <EmptyDescription>
                      Quando você corrige a categoria de um lançamento importado, o app aprende e aplica nas próximas importações.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {db.rules.map((r) => (
                    <li key={r.pattern} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">“{r.pattern}”</span>
                      <span aria-hidden className="text-muted-foreground">
                        →
                      </span>
                      <SimpleSelect
                        aria-label={`Categoria para ${r.pattern}`}
                        value={r.categoryId}
                        onChange={(v) => updateRule(r.pattern, v)}
                        options={options}
                        className="w-40"
                      />
                      <Button variant="ghost" size="icon-sm" aria-label={`Excluir regra ${r.pattern}`} onClick={() => deleteRule(r.pattern)}>
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </TabPage>
  )
}

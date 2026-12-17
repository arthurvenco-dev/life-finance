import { lazy, Suspense, useDeferredValue, useMemo, useState } from 'react'
import { FileUp, Plus, Search } from 'lucide-react'
import { useQuickEntry } from '@/components/forms/quick-entry-context'
import { SimpleSelect } from '@/components/forms/simple-select'
import { TabPage } from '@/components/shell/tab-page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useDB } from '@/data/store'
import type { Transaction } from '@/data/types'
import { useMe } from '@/hooks/session-context'
import { mine, monthTransactions, summarize } from '@/lib/finance'
import { formatBRL, formatDateLong, monoColor, monthLabel, normalizeText } from '@/lib/format'
import { cn } from '@/lib/utils'

const ImportDialog = lazy(() => import('@/components/import/import-dialog'))

type TypeFilter = 'todos' | 'despesa' | 'receita'

export default function TransactionsPage() {
  const db = useDB()
  const { me, month } = useMe()
  const openEntry = useQuickEntry()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [type, setType] = useState<TypeFilter>('todos')
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [importOpen, setImportOpen] = useState(false)

  const categories = useMemo(() => new Map(db.categories.map((c) => [c.id, c])), [db.categories])
  const accounts = useMemo(() => new Map(db.accounts.map((a) => [a.id, a])), [db.accounts])
  const visibleAccounts = mine(db.accounts, me)

  const filtered = useMemo(() => {
    const q = normalizeText(deferredQuery)
    return monthTransactions(mine(db.transactions, me), month)
      .filter(
        (t) =>
          (type === 'todos' || t.type === type) &&
          (!categoryId || t.categoryId === categoryId) &&
          (!accountId || t.accountId === accountId) &&
          (!q || normalizeText(t.description).includes(q)),
      )
      .toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  }, [db.transactions, me, month, type, categoryId, accountId, deferredQuery])

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of filtered) {
      const list = map.get(t.date)
      if (list) list.push(t)
      else map.set(t.date, [t])
    }
    return [...map.entries()]
  }, [filtered])

  const totals = summarize(filtered)
  const hasFilters = !!(query || type !== 'todos' || categoryId || accountId)

  return (
    <TabPage
      title="Lançamentos"
      description={monthLabel(month)}
      actions={
        <>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <FileUp data-icon="inline-start" />
            Importar extrato
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative lg:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar por descrição"
              placeholder="Buscar descrição"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8"
            />
          </div>
          <ToggleGroup
            aria-label="Tipo"
            variant="outline"
            size="sm"
            spacing={0}
            value={[type]}
            onValueChange={(v: string[]) => v[0] && setType(v[0] as TypeFilter)}
          >
            <ToggleGroupItem value="todos">Todos</ToggleGroupItem>
            <ToggleGroupItem value="despesa">Despesas</ToggleGroupItem>
            <ToggleGroupItem value="receita">Receitas</ToggleGroupItem>
          </ToggleGroup>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <SimpleSelect
              aria-label="Categoria"
              className="w-full sm:w-40"
              value={categoryId}
              onChange={setCategoryId}
              options={[{ value: '', label: 'Todas as categorias' }, ...db.categories.map((c) => ({ value: c.id, label: c.name }))]}
            />
            <SimpleSelect
              aria-label="Conta"
              className="w-full sm:w-36"
              value={accountId}
              onChange={setAccountId}
              options={[{ value: '', label: 'Todas as contas' }, ...visibleAccounts.map((a) => ({ value: a.id, label: a.name }))]}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs tabular-nums">
          <span className="text-pos">+ {formatBRL(totals.income)}</span>
          <span className="text-neg">− {formatBRL(totals.expense)}</span>
          <span className="text-muted-foreground">= {formatBRL(totals.balance)}</span>
          <span className="text-muted-foreground">{filtered.length} lançamentos</span>
        </div>
      </div>

      {groups.length === 0 ? (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{hasFilters ? 'Nada com esses filtros' : `Nenhum lançamento em ${monthLabel(month)}`}</EmptyTitle>
                <EmptyDescription>
                  {hasFilters ? 'Limpe os filtros para ver tudo do mês.' : 'Lance manualmente ou importe o extrato do banco.'}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent className="flex-row justify-center">
                {hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQuery('')
                      setType('todos')
                      setCategoryId('')
                      setAccountId('')
                    }}
                  >
                    Limpar filtros
                  </Button>
                ) : (
                  <>
                    <Button onClick={() => openEntry()}>
                      <Plus data-icon="inline-start" />
                      Novo lançamento
                    </Button>
                    <Button variant="outline" onClick={() => setImportOpen(true)}>
                      Importar extrato
                    </Button>
                  </>
                )}
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map(([date, list]) => (
            <section key={date} className="flex flex-col gap-1 [content-visibility:auto] [contain-intrinsic-size:auto_200px]">
              <h2 className="hud px-1 text-[10px]">{formatDateLong(date)}</h2>
              <Card size="sm" className="py-1">
                <ul className="flex flex-col divide-y divide-border">
                  {list.map((t) => {
                    const cat = categories.get(t.categoryId)
                    const acc = accounts.get(t.accountId)
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => openEntry({ transaction: t })}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-foreground/3 focus-visible:bg-foreground/5 focus-visible:outline-none"
                        >
                          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: monoColor(cat?.color) }} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm">{t.description}</span>
                            <span className="truncate text-xs text-muted-foreground">
                              {cat?.name ?? 'Sem categoria'} · {acc?.name ?? 'Conta removida'}
                            </span>
                          </span>
                          {t.recurringId ? <Badge variant="outline">Recorrente</Badge> : null}
                          {t.source !== 'manual' ? (
                            <Badge variant="outline" className="hidden sm:inline-flex">
                              {t.source === 'openfinance' ? 'OPEN FINANCE' : t.source.toUpperCase()}
                            </Badge>
                          ) : null}
                          <span className={cn('shrink-0 text-sm tabular-nums', t.type === 'receita' ? 'text-pos' : 'text-foreground')}>
                            {t.type === 'receita' ? '+' : '−'} {formatBRL(t.amount)}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}

      {importOpen ? (
        <Suspense fallback={null}>
          <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
        </Suspense>
      ) : null}
    </TabPage>
  )
}

import { supabase } from '@/lib/supabase'
import type { Account, Category, CategoryRule, Contribution, DB, Goal, Investment, Recurring, Transaction } from './types'

/* ---------- Linhas do banco (snake_case) ---------- */

interface AccountRow {
  id: string
  owner_id: string
  name: string
  initial_balance: number
  bank_balance: number | null
  bank_balance_date: string | null
}
interface CategoryRow {
  id: string
  name: string
  color: string
  budget: number | null
}
interface TransactionRow {
  id: string
  owner_id: string
  type: Transaction['type']
  amount: number
  date: string
  category_id: string
  description: string
  account_id: string
  source: Transaction['source']
  fit_id: string | null
  import_key: string | null
  recurring_id: string | null
  investment_id: string | null
  created_at: string
}
interface RecurringRow {
  id: string
  owner_id: string
  name: string
  type: Recurring['type']
  amount: number
  day: number
  account_id: string
  category_id: string
}
interface GoalRow {
  id: string
  owner_id: string
  name: string
  target: number
  deadline: string | null
}
interface ContributionRow {
  id: string
  owner_id: string
  goal_id: string
  amount: number
  date: string
  account_id: string
}
interface InvestmentRow {
  id: string
  owner_id: string
  name: string
  type: Investment['type']
  institution: string
  invested: number | null
  balance: number
  balance_date: string
  source: Investment['source']
  external_id: string | null
  sold_date: string | null
  sold_value: number | null
}
interface RuleRow {
  pattern: string
  category_id: string
}

/* ---------- Conversões ---------- */

const undef = <T>(v: T | null) => v ?? undefined

export const fromRow = {
  account: (r: AccountRow): Account => ({
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    initialBalance: Number(r.initial_balance),
    bankBalance:
      r.bank_balance !== null && r.bank_balance_date ? { value: Number(r.bank_balance), date: r.bank_balance_date } : undefined,
  }),
  category: (r: CategoryRow): Category => ({
    id: r.id,
    name: r.name,
    color: r.color,
    budget: r.budget === null || r.budget === undefined ? undefined : Number(r.budget),
  }),
  transaction: (r: TransactionRow): Transaction => ({
    id: r.id,
    ownerId: r.owner_id,
    type: r.type,
    amount: Number(r.amount),
    date: r.date,
    categoryId: r.category_id,
    description: r.description,
    accountId: r.account_id,
    source: r.source,
    fitId: undef(r.fit_id),
    importKey: undef(r.import_key),
    recurringId: undef(r.recurring_id),
    investmentId: undef(r.investment_id),
    createdAt: Date.parse(r.created_at),
  }),
  recurring: (r: RecurringRow): Recurring => ({
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    type: r.type,
    amount: Number(r.amount),
    day: r.day,
    accountId: r.account_id,
    categoryId: r.category_id,
  }),
  goal: (r: GoalRow): Goal => ({
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    target: Number(r.target),
    deadline: undef(r.deadline),
  }),
  contribution: (r: ContributionRow): Contribution => ({
    id: r.id,
    ownerId: r.owner_id,
    goalId: r.goal_id,
    amount: Number(r.amount),
    date: r.date,
    accountId: r.account_id,
  }),
  rule: (r: RuleRow): CategoryRule => ({ pattern: r.pattern, categoryId: r.category_id }),
  investment: (r: InvestmentRow): Investment => ({
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    type: r.type,
    institution: r.institution,
    invested: r.invested === null ? undefined : Number(r.invested),
    balance: Number(r.balance),
    balanceDate: r.balance_date,
    source: r.source,
    externalId: undef(r.external_id),
    soldDate: undef(r.sold_date),
    soldValue: r.sold_value === null || r.sold_value === undefined ? undefined : Number(r.sold_value),
  }),
}

/** Só os campos presentes em `patch` (para updates parciais). */
function pick<T extends object>(patch: Partial<T>, map: { [K in keyof T]?: (v: T[K]) => [string, unknown] }) {
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(patch) as (keyof T)[]) {
    const fn = map[k]
    if (fn) {
      const [col, val] = fn(patch[k] as T[keyof T])
      out[col] = val ?? null
    }
  }
  return out
}

export const toRow = {
  account: (a: Partial<Account>) =>
    pick<Account>(a, {
      id: (v) => ['id', v],
      ownerId: (v) => ['owner_id', v],
      name: (v) => ['name', v],
      initialBalance: (v) => ['initial_balance', v],
    }),
  /** bankBalance vira duas colunas. */
  accountBankBalance: (b: Account['bankBalance']) => ({
    bank_balance: b?.value ?? null,
    bank_balance_date: b?.date ?? null,
  }),
  category: (c: Partial<Category>) =>
    pick<Category>(c, { id: (v) => ['id', v], name: (v) => ['name', v], color: (v) => ['color', v], budget: (v) => ['budget', v] }),
  transaction: (t: Partial<Transaction>) =>
    pick<Transaction>(t, {
      id: (v) => ['id', v],
      ownerId: (v) => ['owner_id', v],
      type: (v) => ['type', v],
      amount: (v) => ['amount', v],
      date: (v) => ['date', v],
      categoryId: (v) => ['category_id', v],
      description: (v) => ['description', v],
      accountId: (v) => ['account_id', v],
      source: (v) => ['source', v],
      fitId: (v) => ['fit_id', v],
      importKey: (v) => ['import_key', v],
      recurringId: (v) => ['recurring_id', v],
      investmentId: (v) => ['investment_id', v],
      createdAt: (v) => ['created_at', new Date(v).toISOString()],
    }),
  recurring: (r: Partial<Recurring>) =>
    pick<Recurring>(r, {
      id: (v) => ['id', v],
      ownerId: (v) => ['owner_id', v],
      name: (v) => ['name', v],
      type: (v) => ['type', v],
      amount: (v) => ['amount', v],
      day: (v) => ['day', v],
      accountId: (v) => ['account_id', v],
      categoryId: (v) => ['category_id', v],
    }),
  goal: (g: Partial<Goal>) =>
    pick<Goal>(g, {
      id: (v) => ['id', v],
      ownerId: (v) => ['owner_id', v],
      name: (v) => ['name', v],
      target: (v) => ['target', v],
      deadline: (v) => ['deadline', v],
    }),
  contribution: (c: Partial<Contribution>) =>
    pick<Contribution>(c, {
      id: (v) => ['id', v],
      ownerId: (v) => ['owner_id', v],
      goalId: (v) => ['goal_id', v],
      amount: (v) => ['amount', v],
      date: (v) => ['date', v],
      accountId: (v) => ['account_id', v],
    }),
  investment: (i: Partial<Investment>) =>
    pick<Investment>(i, {
      id: (v) => ['id', v],
      ownerId: (v) => ['owner_id', v],
      name: (v) => ['name', v],
      type: (v) => ['type', v],
      institution: (v) => ['institution', v],
      invested: (v) => ['invested', v],
      balance: (v) => ['balance', v],
      balanceDate: (v) => ['balance_date', v],
      source: (v) => ['source', v],
      externalId: (v) => ['external_id', v],
      soldDate: (v) => ['sold_date', v],
      soldValue: (v) => ['sold_value', v],
    }),
}

/* ---------- Carga inicial ---------- */

async function all<T>(table: string, order?: string): Promise<T[]> {
  let q = supabase.from(table).select('*')
  if (order) q = q.order(order)
  const { data, error } = await q
  if (error) throw error
  return data as T[]
}

/** Lê tudo do usuário logado (o RLS garante que só vêm as linhas dele). */
export async function fetchAll(): Promise<DB> {
  const [accounts, categories, transactions, recurrings, goals, contributions, rules, investments] = await Promise.all([
    all<AccountRow>('accounts', 'created_at'),
    all<CategoryRow>('categories', 'created_at'),
    all<TransactionRow>('transactions', 'created_at'),
    all<RecurringRow>('recurrings', 'created_at'),
    all<GoalRow>('goals', 'created_at'),
    all<ContributionRow>('contributions', 'created_at'),
    all<RuleRow>('category_rules', 'updated_at'),
    all<InvestmentRow>('investments', 'created_at'),
  ])
  return {
    version: 2,
    accounts: accounts.map(fromRow.account),
    categories: categories.map(fromRow.category),
    transactions: transactions.map(fromRow.transaction),
    recurrings: recurrings.map(fromRow.recurring),
    goals: goals.map(fromRow.goal),
    contributions: contributions.map(fromRow.contribution),
    rules: rules.map(fromRow.rule).reverse(),
    investments: investments.map(fromRow.investment),
  }
}

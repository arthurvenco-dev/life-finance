import type { UserId } from '@/config/users'
import { normalizeText } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { toRow } from './remote'
import { persist, updateDB } from './store'
import type { Account, Category, Contribution, Goal, Investment, Recurring, Transaction } from './types'

/**
 * Cada ação atualiza a cópia local na hora e grava no Supabase em seguida
 * (o RLS garante que só as linhas do próprio usuário são afetadas).
 */
export function newId() {
  return crypto.randomUUID()
}

export type TransactionInput = Omit<Transaction, 'id' | 'createdAt' | 'source'> & {
  source?: Transaction['source']
}

/* Lançamentos */
export function addTransaction(input: TransactionInput) {
  const tx: Transaction = { source: 'manual', ...input, id: newId(), createdAt: Date.now() }
  updateDB((db) => ({ ...db, transactions: [...db.transactions, tx] }))
  void persist('lançamento', () => supabase.from('transactions').insert(toRow.transaction(tx)))
  return tx
}

export function addTransactions(list: TransactionInput[]) {
  if (list.length === 0) return
  const now = Date.now()
  const txs: Transaction[] = list.map((t, i) => ({ source: 'manual', ...t, id: newId(), createdAt: now + i }))
  updateDB((db) => ({ ...db, transactions: [...db.transactions, ...txs] }))
  void persist('importação', () => supabase.from('transactions').insert(txs.map((t) => toRow.transaction(t))))
}

export function updateTransaction(id: string, patch: Partial<Transaction>) {
  updateDB((db) => ({
    ...db,
    transactions: db.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  }))
  void persist('lançamento', () => supabase.from('transactions').update(toRow.transaction(patch)).eq('id', id))
}

export function deleteTransaction(id: string) {
  updateDB((db) => ({ ...db, transactions: db.transactions.filter((t) => t.id !== id) }))
  void persist('exclusão do lançamento', () => supabase.from('transactions').delete().eq('id', id))
}

export function linkRecurring(transactionId: string, recurringId: string | undefined) {
  updateTransaction(transactionId, { recurringId })
}

/* Categorias (cada usuário tem a própria lista) */
export function addCategory(name: string, color: string) {
  const cat: Category = { id: newId(), name, color }
  updateDB((db) => ({ ...db, categories: [...db.categories, cat] }))
  void persist('categoria', () => supabase.from('categories').insert(toRow.category(cat)))
  return cat
}

export function updateCategory(id: string, patch: Partial<Category>) {
  updateDB((db) => ({
    ...db,
    categories: db.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
  }))
  void persist('categoria', () => supabase.from('categories').update(toRow.category(patch)).eq('id', id))
}

/** Remove a categoria e move os lançamentos e recorrentes para `fallbackId`. */
export function deleteCategory(id: string, fallbackId: string) {
  updateDB((db) => ({
    ...db,
    categories: db.categories.filter((c) => c.id !== id),
    transactions: db.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: fallbackId } : t)),
    recurrings: db.recurrings.map((r) => (r.categoryId === id ? { ...r, categoryId: fallbackId } : r)),
    rules: db.rules.filter((r) => r.categoryId !== id),
  }))
  void persist('exclusão da categoria', async () => {
    for (const table of ['transactions', 'recurrings'] as const) {
      const { error } = await supabase.from(table).update({ category_id: fallbackId }).eq('category_id', id)
      if (error) return { error }
    }
    return supabase.from('categories').delete().eq('id', id)
  })
}

/** Aprende "descrição → categoria" a partir de uma correção do usuário. */
export function learnRule(description: string, categoryId: string) {
  const pattern = normalizeText(description).split(' ').filter((w) => w.length >= 3).slice(0, 2).join(' ')
  if (!pattern) return
  updateDB((db) => ({
    ...db,
    rules: [{ pattern, categoryId }, ...db.rules.filter((r) => r.pattern !== pattern)],
  }))
  void persist('regra de categoria', () =>
    supabase
      .from('category_rules')
      .upsert({ pattern, category_id: categoryId, updated_at: new Date().toISOString() }, { onConflict: 'owner_id,pattern' }),
  )
}

export function deleteRule(pattern: string) {
  updateDB((db) => ({ ...db, rules: db.rules.filter((r) => r.pattern !== pattern) }))
  void persist('exclusão da regra', () => supabase.from('category_rules').delete().eq('pattern', pattern))
}

export function updateRule(pattern: string, categoryId: string) {
  updateDB((db) => ({ ...db, rules: db.rules.map((r) => (r.pattern === pattern ? { ...r, categoryId } : r)) }))
  void persist('regra de categoria', () =>
    supabase.from('category_rules').update({ category_id: categoryId, updated_at: new Date().toISOString() }).eq('pattern', pattern),
  )
}

/* Contas */
export function addAccount(input: Omit<Account, 'id'>) {
  const acc: Account = { ...input, id: newId() }
  updateDB((db) => ({ ...db, accounts: [...db.accounts, acc] }))
  void persist('conta', () =>
    supabase.from('accounts').insert({ ...toRow.account(acc), ...toRow.accountBankBalance(acc.bankBalance) }),
  )
  return acc
}

export function updateAccount(id: string, patch: Partial<Account>) {
  updateDB((db) => ({
    ...db,
    accounts: db.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
  }))
  const row = { ...toRow.account(patch), ...('bankBalance' in patch ? toRow.accountBankBalance(patch.bankBalance) : {}) }
  void persist('conta', () => supabase.from('accounts').update(row).eq('id', id))
}

/** Apaga a conta; lançamentos, recorrentes e aportes dela saem junto (cascata no banco). */
export function deleteAccount(id: string) {
  updateDB((db) => ({
    ...db,
    accounts: db.accounts.filter((a) => a.id !== id),
    transactions: db.transactions.filter((t) => t.accountId !== id),
    recurrings: db.recurrings.filter((r) => r.accountId !== id),
    contributions: db.contributions.filter((c) => c.accountId !== id),
  }))
  void persist('exclusão da conta', () => supabase.from('accounts').delete().eq('id', id))
}

/* Recorrentes */
export function addRecurring(input: Omit<Recurring, 'id'>) {
  const rec: Recurring = { ...input, id: newId() }
  updateDB((db) => ({ ...db, recurrings: [...db.recurrings, rec] }))
  void persist('recorrente', () => supabase.from('recurrings').insert(toRow.recurring(rec)))
}

export function updateRecurring(id: string, patch: Partial<Recurring>) {
  updateDB((db) => ({
    ...db,
    recurrings: db.recurrings.map((r) => (r.id === id ? { ...r, ...patch } : r)),
  }))
  void persist('recorrente', () => supabase.from('recurrings').update(toRow.recurring(patch)).eq('id', id))
}

export function deleteRecurring(id: string) {
  updateDB((db) => ({
    ...db,
    recurrings: db.recurrings.filter((r) => r.id !== id),
    transactions: db.transactions.map((t) => (t.recurringId === id ? { ...t, recurringId: undefined } : t)),
  }))
  void persist('exclusão do recorrente', () => supabase.from('recurrings').delete().eq('id', id))
}

/* Metas e aportes */
export function addGoal(input: Omit<Goal, 'id'>) {
  const goal: Goal = { ...input, id: newId() }
  updateDB((db) => ({ ...db, goals: [...db.goals, goal] }))
  void persist('meta', () => supabase.from('goals').insert(toRow.goal(goal)))
}

export function updateGoal(id: string, patch: Partial<Goal>) {
  updateDB((db) => ({ ...db, goals: db.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }))
  void persist('meta', () => supabase.from('goals').update(toRow.goal(patch)).eq('id', id))
}

export function deleteGoal(id: string) {
  updateDB((db) => ({
    ...db,
    goals: db.goals.filter((g) => g.id !== id),
    contributions: db.contributions.filter((c) => c.goalId !== id),
  }))
  void persist('exclusão da meta', () => supabase.from('goals').delete().eq('id', id))
}

export function addContribution(input: Omit<Contribution, 'id'>) {
  const c: Contribution = { ...input, id: newId() }
  updateDB((db) => ({ ...db, contributions: [...db.contributions, c] }))
  void persist('aporte', () => supabase.from('contributions').insert(toRow.contribution(c)))
}

export function deleteContribution(id: string) {
  updateDB((db) => ({ ...db, contributions: db.contributions.filter((c) => c.id !== id) }))
  void persist('exclusão do aporte', () => supabase.from('contributions').delete().eq('id', id))
}

/* Investimentos */
export function addInvestment(input: Omit<Investment, 'id' | 'source' | 'externalId'>) {
  const inv: Investment = { ...input, source: 'manual', id: newId() }
  updateDB((db) => ({ ...db, investments: [...db.investments, inv] }))
  void persist('investimento', () => supabase.from('investments').insert(toRow.investment(inv)))
  return inv
}

export function updateInvestment(id: string, patch: Partial<Investment>) {
  updateDB((db) => ({ ...db, investments: db.investments.map((i) => (i.id === id ? { ...i, ...patch } : i)) }))
  void persist('investimento', () => supabase.from('investments').update(toRow.investment(patch)).eq('id', id))
}

export function deleteInvestment(id: string) {
  updateDB((db) => ({ ...db, investments: db.investments.filter((i) => i.id !== id) }))
  void persist('exclusão do investimento', () => supabase.from('investments').delete().eq('id', id))
}

export type { UserId }

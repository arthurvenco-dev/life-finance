import type { UserId } from '@/config/users'
import type { Account, DB, Goal, Recurring, Transaction } from '@/data/types'
import { daysBetween, dueDate, monthOf, normalizeText } from './format'

/** Cada usuário vê só o que é dele (o compartilhamento entre os dois está desligado). */
export function mine<T extends { ownerId: UserId }>(items: readonly T[], me: UserId) {
  return items.filter((i) => i.ownerId === me)
}

export function monthTransactions(txs: readonly Transaction[], month: string) {
  return txs.filter((t) => monthOf(t.date) === month)
}

/** Aplicação em investimento: o dinheiro só mudou de lugar, então não é gasto nem mexe no saldo do mês. */
export function isApplication(t: Transaction) {
  return t.type === 'despesa' && !!t.investmentId
}

export function summarize(txs: readonly Transaction[]) {
  let income = 0
  let expense = 0
  for (const t of txs) {
    if (t.type === 'receita') income += t.amount
    else if (!isApplication(t)) expense += t.amount
  }
  return { income, expense, balance: income - expense }
}

/** Saldo = saldo inicial + receitas − despesas − aportes em metas saídos da conta. */
export function accountBalance(account: Account, db: Pick<DB, 'transactions' | 'contributions'>) {
  let balance = account.initialBalance
  for (const t of db.transactions) {
    if (t.accountId !== account.id) continue
    balance += t.type === 'receita' ? t.amount : -t.amount
  }
  for (const c of db.contributions) if (c.accountId === account.id) balance -= c.amount
  return balance
}

export function goalProgress(goal: Goal, db: DB) {
  let saved = 0
  for (const c of db.contributions) if (c.goalId === goal.id) saved += c.amount
  return { saved }
}

export function byCategory(txs: readonly Transaction[], type: Transaction['type'] = 'despesa') {
  const map = new Map<string, number>()
  for (const t of txs) {
    if (t.type !== type || isApplication(t)) continue
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount)
  }
  return [...map.entries()].map(([categoryId, total]) => ({ categoryId, total })).toSorted((a, b) => b.total - a.total)
}

/* ---------- Recorrentes: checklist e correspondência ---------- */

const AMOUNT_TOLERANCE = 0.1
const DAY_WINDOW = 7

function words(s: string) {
  return new Set(normalizeText(s).split(' ').filter((w) => w.length >= 3))
}

/** Semelhança de descrições entre 0 e 1 (palavras em comum ou uma contendo a outra). */
export function textSimilarity(a: string, b: string) {
  const na = normalizeText(a)
  const nb = normalizeText(b)
  if (!na || !nb) return 0
  if (na.includes(nb) || nb.includes(na)) return 1
  const wa = words(a)
  const wb = words(b)
  let common = 0
  for (const w of wa) if (wb.has(w)) common++
  const union = wa.size + wb.size - common
  return union === 0 ? 0 : common / union
}

/** Pontua o quanto um lançamento parece quitar o recorrente (null = não parece). */
export function matchScore(rec: Recurring, tx: Transaction, month: string) {
  if (tx.accountId !== rec.accountId || tx.type !== rec.type) return null
  const amountDiff = Math.abs(tx.amount - rec.amount) / rec.amount
  if (amountDiff > AMOUNT_TOLERANCE) return null
  const dayDiff = Math.abs(daysBetween(dueDate(month, rec.day), tx.date))
  if (dayDiff > DAY_WINDOW) return null
  const sim = textSimilarity(rec.name, tx.description)
  return 0.4 * (1 - amountDiff / AMOUNT_TOLERANCE) + 0.3 * (1 - dayDiff / DAY_WINDOW) + 0.3 * sim
}

export interface ChecklistItem {
  recurring: Recurring
  due: string
  paidBy?: Transaction
  suggestion?: Transaction
}

export function recurringChecklist(db: DB, month: string, me: UserId): ChecklistItem[] {
  const txs = monthTransactions(mine(db.transactions, me), month)
  const linked = new Map<string, Transaction>()
  for (const t of txs) if (t.recurringId) linked.set(t.recurringId, t)
  return mine(db.recurrings, me)
    .map((recurring) => {
      const due = dueDate(month, recurring.day)
      const paidBy = linked.get(recurring.id)
      if (paidBy) return { recurring, due, paidBy }
      let best: Transaction | undefined
      let bestScore = 0
      for (const t of txs) {
        if (t.recurringId) continue
        const s = matchScore(recurring, t, month)
        if (s !== null && s > bestScore) {
          best = t
          bestScore = s
        }
      }
      return { recurring, due, suggestion: best }
    })
    .toSorted((a, b) => a.recurring.day - b.recurring.day)
}

/** Sugere categoria pelas regras aprendidas e pelo histórico. */
export function suggestCategory(db: DB, description: string): string | undefined {
  const norm = normalizeText(description)
  if (!norm) return undefined
  for (const r of db.rules) if (norm.includes(r.pattern)) return r.categoryId
  const firstWord = norm.split(' ').find((w) => w.length >= 3)
  if (!firstWord) return undefined
  for (let i = db.transactions.length - 1; i >= 0; i--) {
    const t = db.transactions[i]
    if (normalizeText(t.description).startsWith(firstWord)) return t.categoryId
  }
  return undefined
}

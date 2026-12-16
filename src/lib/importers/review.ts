import type { DB, Transaction } from '@/data/types'
import { matchScore, suggestCategory } from '@/lib/finance'
import { daysBetween, monthOf, normalizeText } from '@/lib/format'
import type { ParsedRow } from './types'

export type RowStatus = 'novo' | 'importado' | 'duplicado'

export interface ReviewRow extends ParsedRow {
  key: string
  type: Transaction['type']
  cents: number
  status: RowStatus
  include: boolean
  categoryId: string
  suggestedCategory: boolean
  recurringId?: string
  recurringName?: string
  importKey: string
  duplicateOf?: Transaction
}

export function importKeyOf(r: ParsedRow) {
  return `${r.date}|${r.amount}|${normalizeText(r.description)}`
}

/**
 * Deduplicação: ignora o que já foi importado (FITID no OFX; data + valor + descrição no CSV)
 * e marca "possível duplicado" quando bate com um lançamento manual.
 */
export function buildReview(db: DB, rows: ParsedRow[], accountId: string, fallbackCategory: string): ReviewRow[] {
  const accTx = db.transactions.filter((t) => t.accountId === accountId)
  const fitIds = new Set(accTx.map((t) => t.fitId).filter(Boolean))
  const keys = new Set(accTx.map((t) => t.importKey).filter(Boolean))
  const usedRecurring = new Set(accTx.filter((t) => t.recurringId).map((t) => `${t.recurringId}|${monthOf(t.date)}`))
  const recurrings = db.recurrings.filter((r) => r.accountId === accountId)

  return rows.map((r, i) => {
    const type = r.amount < 0 ? 'despesa' : 'receita'
    const cents = Math.abs(r.amount)
    const importKey = importKeyOf(r)
    const already = (r.fitId && fitIds.has(r.fitId)) || keys.has(importKey)
    const duplicateOf = already
      ? undefined
      : accTx.find(
          (t) => t.source === 'manual' && t.type === type && t.amount === cents && Math.abs(daysBetween(t.date, r.date)) <= 3,
        )
    const status: RowStatus = already ? 'importado' : duplicateOf ? 'duplicado' : 'novo'
    const suggested = suggestCategory(db, r.description)

    // sugestão de vínculo com o checklist de recorrentes
    const fake = { ...r, type, amount: cents, accountId } as Transaction
    let rec: (typeof recurrings)[number] | undefined
    let best = 0
    for (const candidate of recurrings) {
      if (usedRecurring.has(`${candidate.id}|${monthOf(r.date)}`)) continue
      const s = matchScore(candidate, fake, monthOf(r.date))
      if (s !== null && s > best) {
        best = s
        rec = candidate
      }
    }
    if (rec && status !== 'importado') usedRecurring.add(`${rec.id}|${monthOf(r.date)}`)

    return {
      ...r,
      key: `${i}`,
      type,
      cents,
      status,
      include: status === 'novo',
      categoryId: suggested ?? rec?.categoryId ?? fallbackCategory,
      suggestedCategory: !!suggested,
      recurringId: rec?.id,
      recurringName: rec?.name,
      importKey,
      duplicateOf,
    }
  })
}

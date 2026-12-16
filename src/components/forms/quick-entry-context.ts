import { createContext, use } from 'react'
import type { Recurring, Transaction } from '@/data/types'

export type OpenOptions = { transaction?: Transaction; recurring?: Recurring; month?: string }

export const QuickEntryContext = createContext<((opts?: OpenOptions) => void) | null>(null)

/** Abre o lançamento rápido (novo, edição ou a partir de um recorrente). */
export function useQuickEntry() {
  const ctx = use(QuickEntryContext)
  if (!ctx) throw new Error('useQuickEntry fora do QuickEntryProvider')
  return ctx
}

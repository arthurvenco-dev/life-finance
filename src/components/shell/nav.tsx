import { createContext, use } from 'react'

export type NavPhase = 'idle' | 'launching' | 'leaving'

export interface NavValue {
  /** Raio em destaque no seletor do Início (índice em RAYS). */
  selected: number
  setSelected: (i: number) => void
  phase: NavPhase
  launching: number | null
  /** Abre a aba do raio i: o raio brilha e se estende, o fundo escurece, a aba aparece. */
  launch: (i: number) => void
  /** Volta ao Início fazendo o inverso. */
  back: () => void
}

export const NavContext = createContext<NavValue | null>(null)

export function useNav() {
  const ctx = use(NavContext)
  if (!ctx) throw new Error('useNav fora do Shell')
  return ctx
}

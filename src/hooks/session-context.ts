import { createContext, use } from 'react'
import type { UserId } from '@/config/users'

export interface SessionValue {
  /** false enquanto o Supabase restaura a sessão salva. */
  ready: boolean
  userId: UserId | null
  /** Nome exibido (tabela `profiles`). */
  name: string
  month: string
  setMonth: (m: string) => void
  /** Retorna uma mensagem de erro, ou null se entrou. */
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

export const SessionContext = createContext<SessionValue | null>(null)

export function useSession() {
  const ctx = use(SessionContext)
  if (!ctx) throw new Error('useSession fora do SessionProvider')
  return ctx
}

/** Para telas autenticadas: garante o usuário. */
export function useMe() {
  const s = useSession()
  if (!s.userId) throw new Error('sem usuário')
  return { ...s, me: s.userId }
}

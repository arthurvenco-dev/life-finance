import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { UserId } from '@/config/users'
import { clearDB, loadDB } from '@/data/store'
import { currentMonth } from '@/lib/format'
import { clearLoginAttempts, loginWaitSeconds, recordLoginAttempt } from '@/lib/login-limit'
import { supabase } from '@/lib/supabase'
import { SessionContext, type SessionValue } from './session-context'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [userId, setUserId] = useState<UserId | null>(null)
  const [name, setName] = useState('')
  const [month, setMonth] = useState(currentMonth)

  // Virada de mês com o app aberto: se você estava no mês corrente, acompanha o calendário.
  const [today, setToday] = useState(currentMonth)
  useEffect(() => {
    const check = () => setToday(currentMonth())
    const timer = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])
  const [seenToday, setSeenToday] = useState(today)
  if (seenToday !== today) {
    setSeenToday(today)
    if (month === seenToday) setMonth(today)
  }

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Carrega (ou limpa) os dados e o nome sempre que o usuário muda.
  useEffect(() => {
    if (!userId) {
      clearDB()
      return
    }
    void loadDB(userId)
    let cancelled = false
    void supabase
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setName(data?.display_name ?? '')
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const signIn = useCallback(async (email: string, password: string) => {
    const wait = loginWaitSeconds()
    if (wait > 0) return `Muitas tentativas. Tente de novo em ${wait} s.`
    recordLoginAttempt()
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) {
      clearLoginAttempts()
      return null
    }
    if (error.status === 429) return 'Muitas tentativas. Espere um pouco e tente de novo.'
    if (error.message.toLowerCase().includes('invalid login')) return 'E-mail ou senha incorretos.'
    return 'Não foi possível entrar agora. Verifique a conexão e tente de novo.'
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo<SessionValue>(
    () => ({ ready, userId, name, month, setMonth, signIn, signOut }),
    [ready, userId, name, month, signIn, signOut],
  )

  return <SessionContext value={value}>{children}</SessionContext>
}

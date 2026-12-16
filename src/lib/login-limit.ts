/**
 * Limite de tentativas de login neste aparelho: 5 por minuto.
 * É uma barreira de interface; o limite que vale contra ataques é o do Supabase
 * (Authentication → Rate Limits), configurado no painel.
 */
const KEY = 'life-finance:login-attempts'
export const LOGIN_MAX_ATTEMPTS = 5
const WINDOW_MS = 60_000

function read(now: number): number[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(list) ? list.filter((t): t is number => typeof t === 'number' && now - t < WINDOW_MS) : []
  } catch {
    return []
  }
}

/** Segundos até poder tentar de novo (0 = pode tentar agora). */
export function loginWaitSeconds(now = Date.now()) {
  const recent = read(now)
  if (recent.length < LOGIN_MAX_ATTEMPTS) return 0
  return Math.ceil((recent[0] + WINDOW_MS - now) / 1000)
}

export function recordLoginAttempt(now = Date.now()) {
  const recent = [...read(now), now]
  try {
    localStorage.setItem(KEY, JSON.stringify(recent))
  } catch {
    /* sem localStorage */
  }
}

export function clearLoginAttempts() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* sem localStorage */
  }
}

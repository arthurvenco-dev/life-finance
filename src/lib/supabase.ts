import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** false quando o .env.local ainda não foi preenchido. */
export const supabaseConfigured = Boolean(url && key)

/** Cliente do navegador: só a chave pública (publishable). Nunca a secret. */
export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true },
})

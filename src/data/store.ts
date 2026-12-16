import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { fetchAll } from './remote'
import { createEmptyDB } from './seed'
import type { DB } from './types'

/**
 * Cópia em memória dos dados do usuário logado, carregada do Supabase no login.
 * As ações (`actions.ts`) atualizam esta cópia na hora (otimista) e gravam no
 * servidor em seguida; se a gravação falhar, recarrega tudo do servidor.
 */
export type DBStatus = 'idle' | 'loading' | 'ready' | 'error'

let state: DB = createEmptyDB()
let status: DBStatus = 'idle'
let loadToken = 0
const listeners = new Set<() => void>()

// Dados locais da fase 1 não são mais usados.
try {
  for (const key of ['live-finance:db:v1', 'live-finance:db:v2', 'live-finance:session:v1']) localStorage.removeItem(key)
} catch {
  // armazenamento indisponível: nada a limpar
}

function emit() {
  for (const l of listeners) l()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getDB() {
  return state
}

/** Atualização local (as ações chamam isto antes de gravar no servidor). */
export function updateDB(updater: (db: DB) => DB) {
  state = updater(state)
  emit()
}

/** Recarrega do servidor sem trocar a tela por "carregando". */
export async function refreshDB() {
  const token = ++loadToken
  const db = await fetchAll()
  if (token !== loadToken) return
  state = db
  emit()
}

export async function loadDB(userId: string) {
  const token = ++loadToken
  status = 'loading'
  emit()
  try {
    const db = await fetchAll()
    if (token !== loadToken) return
    state = db
    status = 'ready'
  } catch (err) {
    if (token !== loadToken) return
    console.error('Falha ao carregar dados de', userId, err)
    status = 'error'
  }
  emit()
}

export function clearDB() {
  loadToken++
  state = createEmptyDB()
  status = 'idle'
  emit()
}

/** Fila: as gravações vão ao servidor na ordem em que aconteceram (ex.: conta antes do lançamento nela). */
let queue: Promise<unknown> = Promise.resolve()

/** Grava no servidor; em caso de erro, avisa e volta ao estado do servidor. */
export function persist(label: string, op: () => PromiseLike<{ error: unknown }>) {
  const run = queue.then(() => write(label, op))
  queue = run.catch(() => undefined)
  return run
}

async function write(label: string, op: () => PromiseLike<{ error: unknown }>) {
  let error: unknown
  try {
    ;({ error } = await op())
  } catch (err) {
    error = err
  }
  if (!error) return true
  console.error(label, error)
  toast.error(`Não foi possível salvar (${label}). Os dados foram recarregados.`)
  try {
    state = await fetchAll()
    emit()
  } catch {
    status = 'error'
    emit()
  }
  return false
}

/** O banco inteiro como valor estável; derive com useMemo. */
export function useDB() {
  return useSyncExternalStore(subscribe, getDB)
}

export function useDBStatus() {
  return useSyncExternalStore(subscribe, () => status)
}

// life-finance · Edge Function "pluggy-sync"
// Sincroniza contas, lançamentos e investimentos do Meu Pluggy para quem está logado.
//
// Ações (POST JSON { action }):
//   status  → { configured, itemIds, lastSyncAt, lastError }
//   save    → { clientId, clientSecret, itemIds[] }  valida no Pluggy e guarda
//   remove  → apaga as credenciais (os dados já importados ficam)
//   sync    → busca tudo no Pluggy e grava no banco
//
// As credenciais nunca voltam para o navegador.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.1'

const PLUGGY = 'https://api.pluggy.ai'
const FIRST_SYNC_DAYS = 90
const OVERLAP_DAYS = 7

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

class UserError extends Error {}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Quem está chamando? (o token do login vem no Authorization)
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) return json({ error: 'Faça login de novo.' }, 401)
  const ownerId = userData.user.id

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Pedido inválido.' }, 400)
  }

  try {
    switch (body.action) {
      case 'status':
        return json(await status(admin, ownerId))
      case 'save':
        return json(await save(admin, ownerId, body))
      case 'remove': {
        const { error: secretErr } = await admin.rpc('pluggy_delete_secret', { p_owner: ownerId })
        if (secretErr) throw secretErr
        const { error } = await admin.from('pluggy_connections').delete().eq('owner_id', ownerId)
        if (error) throw error
        return json({ ok: true })
      }
      case 'sync':
        return json(await sync(admin, ownerId))
      default:
        return json({ error: 'Ação desconhecida.' }, 400)
    }
  } catch (err) {
    if (err instanceof UserError) return json({ error: err.message }, 400)
    console.error(err)
    return json({ error: 'Erro no servidor ao falar com o Pluggy.' }, 500)
  }
})

/* ---------- credenciais ---------- */

async function status(admin: SupabaseClient, ownerId: string) {
  const { data, error } = await admin
    .from('pluggy_connections')
    .select('item_ids, last_sync_at, last_error')
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (error) throw error
  return {
    configured: !!data,
    itemIds: data?.item_ids ?? [],
    lastSyncAt: data?.last_sync_at ?? null,
    lastError: data?.last_error ?? null,
  }
}

async function save(admin: SupabaseClient, ownerId: string, body: Record<string, unknown>) {
  const clientId = String(body.clientId ?? '').trim()
  const clientSecret = String(body.clientSecret ?? '').trim()
  const itemIds = Array.isArray(body.itemIds)
    ? [...new Set(body.itemIds.map((s) => String(s).trim()).filter(Boolean))]
    : []
  if (!clientId || !clientSecret) throw new UserError('Preencha o Client ID e o Client Secret.')
  if (clientId.length > 200 || clientSecret.length > 500) throw new UserError('Credenciais com tamanho inválido.')
  if (itemIds.some((id) => !/^[A-Za-z0-9-]{1,64}$/.test(id))) throw new UserError('Item ID com formato inválido.')
  if (itemIds.length === 0) throw new UserError('Informe ao menos um Item ID.')
  if (itemIds.length > 5) throw new UserError('O plano gratuito permite até 5 conexões.')

  // Valida as credenciais e cada item antes de guardar.
  const apiKey = await pluggyAuth(clientId, clientSecret)
  for (const id of itemIds) {
    const res = await fetch(`${PLUGGY}/items/${encodeURIComponent(id)}`, { headers: { 'X-API-KEY': apiKey } })
    if (!res.ok) throw new UserError(`O Item ID ${id} não foi encontrado nessa aplicação.`)
  }

  const { error } = await admin.from('pluggy_connections').upsert({
    owner_id: ownerId,
    client_id: clientId,
    item_ids: itemIds,
    last_error: null,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  // O segredo vai para o Vault (criptografado), nunca para a tabela.
  const { error: secretErr } = await admin.rpc('pluggy_set_secret', { p_owner: ownerId, p_secret: clientSecret })
  if (secretErr) throw secretErr
  return { ok: true }
}

/* ---------- Pluggy ---------- */

async function pluggyAuth(clientId: string, clientSecret: string) {
  const res = await fetch(`${PLUGGY}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
  })
  if (!res.ok) throw new UserError('Client ID ou Client Secret inválidos (ou o secret venceu).')
  const data = await res.json()
  return data.apiKey as string
}

async function pluggyGet<T>(apiKey: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(path, PLUGGY)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const res = await fetch(url, { headers: { 'X-API-KEY': apiKey } })
  if (!res.ok) throw new Error(`Pluggy ${res.status} em ${url.pathname}: ${await res.text()}`)
  return res.json() as Promise<T>
}

/** Lista paginada por cursor (endpoints /v2). */
async function pluggyAll<T>(apiKey: string, path: string, params: Record<string, string>): Promise<T[]> {
  const out: T[] = []
  let after: string | undefined
  for (let page = 0; page < 50; page++) {
    const data = await pluggyGet<{ results: T[]; next?: string | null }>(apiKey, path, after ? { ...params, after } : params)
    out.push(...data.results)
    if (!data.next) break
    // "next" pode vir como cursor puro ou como URL completa.
    after = data.next.startsWith('http') ? new URL(data.next).searchParams.get('after') ?? undefined : data.next
    if (!after) break
  }
  return out
}

interface PluggyAccount {
  id: string
  name: string
  marketingName?: string | null
  type: string // BANK | CREDIT
  subtype?: string
  balance: number
}

interface PluggyTransaction {
  id: string
  description: string
  amount: number
  date: string
  status?: string
}

interface PluggyInvestment {
  id: string
  name: string
  type: string
  subtype?: string | null
  balance: number
  amount?: number | null
  date?: string | null
  status?: string | null
}

/* ---------- sincronização ---------- */

const cents = (v: number) => Math.round(Math.abs(v) * 100)
const isoDay = (d: Date) => d.toISOString().slice(0, 10)

function normalizeText(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function investmentType(inv: PluggyInvestment) {
  const sub = (inv.subtype ?? '').toUpperCase()
  if (sub.includes('TREASURY')) return 'tesouro'
  if (sub.includes('REAL_ESTATE')) return 'fii'
  switch (inv.type) {
    case 'FIXED_INCOME':
      return 'renda_fixa'
    case 'MUTUAL_FUND':
      return 'fundo'
    case 'EQUITY':
    case 'ETF':
      return 'acao'
    case 'SECURITY':
      return 'previdencia'
    default:
      return 'outro'
  }
}

async function sync(admin: SupabaseClient, ownerId: string) {
  const { data: conn, error } = await admin
    .from('pluggy_connections')
    .select('client_id, item_ids, last_sync_at')
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (error) throw error
  if (!conn) throw new UserError('Configure o Open Finance primeiro.')
  const { data: secret, error: secretErr } = await admin.rpc('pluggy_get_secret', { p_owner: ownerId })
  if (secretErr) throw secretErr
  if (!secret) throw new UserError('Credenciais incompletas: salve o Client Secret de novo.')

  try {
    const result = await runSync(admin, ownerId, { ...conn, client_secret: secret as string })
    await admin
      .from('pluggy_connections')
      .update({ last_sync_at: new Date().toISOString(), last_error: null })
      .eq('owner_id', ownerId)
    return result
  } catch (err) {
    const message = err instanceof UserError ? err.message : 'Falha ao sincronizar. Tente de novo mais tarde.'
    await admin.from('pluggy_connections').update({ last_error: message }).eq('owner_id', ownerId)
    throw err
  }
}

async function runSync(
  admin: SupabaseClient,
  ownerId: string,
  conn: { client_id: string; client_secret: string; item_ids: string[]; last_sync_at: string | null },
) {
  const apiKey = await pluggyAuth(conn.client_id, conn.client_secret)

  // Janela: 90 dias na primeira vez; depois, desde a última sincronização (com folga).
  const from = new Date()
  if (conn.last_sync_at) from.setTime(new Date(conn.last_sync_at).getTime() - OVERLAP_DAYS * 86_400_000)
  else from.setDate(from.getDate() - FIRST_SYNC_DAYS)
  const dateFrom = isoDay(from)
  const today = isoDay(new Date())

  // Categorias e regras do usuário, para categorizar os lançamentos novos.
  const [{ data: cats, error: catErr }, { data: rules, error: ruleErr }] = await Promise.all([
    admin.from('categories').select('id, name').eq('owner_id', ownerId),
    admin.from('category_rules').select('pattern, category_id').eq('owner_id', ownerId).order('updated_at', { ascending: false }),
  ])
  if (catErr) throw catErr
  if (ruleErr) throw ruleErr
  const fallbackCat = cats?.find((c) => c.name === 'Outros')?.id ?? cats?.[0]?.id
  if (!fallbackCat) throw new UserError('Crie ao menos uma categoria antes de sincronizar.')
  const categorize = (description: string) => {
    const norm = normalizeText(description)
    return rules?.find((r) => norm.includes(r.pattern))?.category_id ?? fallbackCat
  }

  const counts = { accounts: 0, transactions: 0, investments: 0 }

  for (const itemId of conn.item_ids) {
    /* contas */
    const { results: accounts } = await pluggyGet<{ results: PluggyAccount[] }>(apiKey, '/accounts', { itemId })
    for (const acc of accounts) {
      const isCard = acc.type === 'CREDIT'
      const { data: existing, error: exErr } = await admin
        .from('accounts')
        .select('id')
        .eq('owner_id', ownerId)
        .eq('external_id', acc.id)
        .maybeSingle()
      if (exErr) throw exErr

      // Saldo do banco (no cartão, a fatura em aberto vira saldo negativo).
      const bankBalance = isCard ? -cents(acc.balance) : Math.round(acc.balance * 100)

      let accountId = existing?.id as string | undefined
      const isNew = !accountId
      if (!accountId) {
        const baseName = (acc.marketingName || acc.name || 'Conta').slice(0, 50)
        const { data: created, error: insErr } = await admin
          .from('accounts')
          .insert({
            owner_id: ownerId,
            name: isCard ? `${baseName} (cartão)`.slice(0, 60) : baseName,
            initial_balance: 0,
            external_id: acc.id,
            bank_balance: bankBalance,
            bank_balance_date: today,
          })
          .select('id')
          .single()
        if (insErr) throw insErr
        accountId = created.id as string
        counts.accounts++
      } else {
        const { error: upErr } = await admin
          .from('accounts')
          .update({ bank_balance: bankBalance, bank_balance_date: today })
          .eq('id', accountId)
        if (upErr) throw upErr
      }

      /* lançamentos */
      const txs = await pluggyAll<PluggyTransaction>(apiKey, '/v2/transactions', {
        accountId: acc.id,
        dateFrom,
        dateTo: today,
      })
      const fitIds = txs.map((t) => `pluggy:${t.id}`)
      const known = new Set<string>()
      for (let i = 0; i < fitIds.length; i += 200) {
        const { data: rows, error: kErr } = await admin
          .from('transactions')
          .select('fit_id')
          .eq('owner_id', ownerId)
          .in('fit_id', fitIds.slice(i, i + 200))
        if (kErr) throw kErr
        for (const r of rows ?? []) known.add(r.fit_id as string)
      }

      const rows = txs
        .filter((t) => t.status !== 'PENDING' && t.amount !== 0 && !known.has(`pluggy:${t.id}`))
        .map((t) => {
          // Conta: negativo = saída. Cartão: positivo = compra.
          const outflow = isCard ? t.amount > 0 : t.amount < 0
          const description = (t.description || 'Sem descrição').slice(0, 200)
          return {
            owner_id: ownerId,
            type: outflow ? 'despesa' : 'receita',
            amount: cents(t.amount),
            date: t.date.slice(0, 10),
            category_id: categorize(description),
            description,
            account_id: accountId,
            source: 'openfinance',
            fit_id: `pluggy:${t.id}`,
          }
        })
      if (rows.length) {
        const { error: txErr } = await admin.from('transactions').insert(rows)
        if (txErr) throw txErr
        counts.transactions += rows.length
      }

      // Conta nova: ajusta o saldo inicial para o saldo do app bater com o do banco.
      if (isNew) {
        const delta = rows.reduce((s, r) => s + (r.type === 'receita' ? r.amount : -r.amount), 0)
        const { error: ibErr } = await admin
          .from('accounts')
          .update({ initial_balance: bankBalance - delta })
          .eq('id', accountId)
        if (ibErr) throw ibErr
      }
    }

    /* investimentos */
    const investments = await pluggyAll<PluggyInvestment>(apiKey, '/v2/investments', { itemId })
    const invRows = investments
      .filter((inv) => inv.status !== 'TOTAL_WITHDRAWAL')
      .map((inv) => ({
        owner_id: ownerId,
        name: (inv.name || 'Investimento').slice(0, 120),
        type: investmentType(inv),
        institution: '',
        invested: null,
        balance: cents(inv.balance ?? 0),
        balance_date: (inv.date ?? today).slice(0, 10),
        source: 'openfinance',
        external_id: inv.id,
      }))
    if (invRows.length) {
      const { error: invErr } = await admin.from('investments').upsert(invRows, { onConflict: 'owner_id,external_id' })
      if (invErr) throw invErr
      counts.investments += invRows.length
    }
  }

  return { ok: true, ...counts }
}

import { parseBRL } from '@/lib/format'
import type { ParsedRow } from './types'

/** Divide o CSV em linhas e células, respeitando aspas. Detecta ; , ou tab. */
export function parseCSV(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const delimiter = [';', ',', '\t'].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best,
  )
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

/** dd/mm/aaaa, dd/mm/aa, dd-mm-aaaa ou aaaa-mm-dd → aaaa-mm-dd */
export function parseDate(s: string) {
  const v = s.trim()
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return ''
}

export interface ColumnMapping {
  date: number
  description: number
  /** coluna única com sinal */
  amount: number
  /** alternativa: colunas separadas de entrada e saída (-1 = não usar) */
  credit: number
  debit: number
  hasHeader: boolean
}

const guess = (headers: string[], words: string[]) =>
  headers.findIndex((h) => words.some((w) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(w)))

export function guessMapping(rows: string[][]): ColumnMapping {
  const header = rows[0] ?? []
  const hasHeader = header.every((c) => parseBRL(c) === null || c === '') && !parseDate(header[0] ?? '')
  const h = hasHeader ? header : []
  const date = Math.max(0, guess(h, ['data', 'date']))
  const description = guess(h, ['descri', 'historico', 'lancamento', 'estabelecimento', 'memo', 'title'])
  const amount = guess(h, ['valor', 'amount', 'quantia'])
  return {
    date,
    description: description >= 0 ? description : Math.min(1, header.length - 1),
    amount: amount >= 0 ? amount : Math.max(0, header.length - 1),
    credit: guess(h, ['entrada', 'credito']),
    debit: guess(h, ['saida', 'debito']),
    hasHeader,
  }
}

export function applyMapping(rows: string[][], map: ColumnMapping): { rows: ParsedRow[]; skipped: number } {
  const data = map.hasHeader ? rows.slice(1) : rows
  const out: ParsedRow[] = []
  let skipped = 0
  const split = map.credit >= 0 && map.debit >= 0
  for (const r of data) {
    const date = parseDate(r[map.date] ?? '')
    let amount: number | null
    if (split) {
      const c = parseBRL(r[map.credit] ?? '') ?? 0
      const d = parseBRL(r[map.debit] ?? '') ?? 0
      amount = c !== 0 ? Math.abs(c) : d !== 0 ? -Math.abs(d) : null
    } else amount = parseBRL(r[map.amount] ?? '')
    const description = (r[map.description] ?? '').trim()
    if (!date || amount === null || amount === 0) {
      skipped++
      continue
    }
    out.push({ date, amount, description: description || 'Sem descrição' })
  }
  return { rows: out, skipped }
}

import { parseBRL } from '@/lib/format'
import type { ParsedStatement } from './types'

const BLOCK = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi

function tag(block: string, name: string) {
  const m = block.match(new RegExp(`<${name}>([^<\\r\\n]*)`, 'i'))
  return m ? m[1].trim() : ''
}

function ofxDate(s: string) {
  const d = s.replace(/\D/g, '').slice(0, 8)
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : ''
}

/** Lê OFX 1.x (SGML) e 2.x (XML). */
export function parseOFX(text: string): ParsedStatement {
  const rows = []
  for (const m of text.matchAll(BLOCK)) {
    const b = m[1]
    const date = ofxDate(tag(b, 'DTPOSTED'))
    const amount = parseBRL(tag(b, 'TRNAMT').replace(',', '.'))
    if (!date || amount === null || amount === 0) continue
    const description = [tag(b, 'NAME'), tag(b, 'MEMO')].filter(Boolean).join(' — ') || 'Sem descrição'
    rows.push({ date, amount, description, fitId: tag(b, 'FITID') || undefined })
  }
  if (rows.length === 0) throw new Error('Nenhum lançamento encontrado no OFX.')

  const ledger = text.match(/<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|$)/i)
  let bankBalance
  if (ledger) {
    const value = parseBRL(tag(ledger[1], 'BALAMT').replace(',', '.'))
    const date = ofxDate(tag(ledger[1], 'DTASOF'))
    if (value !== null && date) bankBalance = { value, date }
  }
  return { rows, bankBalance }
}

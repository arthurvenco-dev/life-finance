import { parseBRL } from '@/lib/format'
import type { ParsedRow } from './types'

/**
 * Extrato em PDF: lê o texto no próprio aparelho (nada é enviado) e procura linhas
 * com data e valor. Cada banco monta o PDF de um jeito, então é uma leitura por
 * aproximação: a tela de revisão mostra tudo antes de salvar.
 */

const MONTHS: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
}

// 1.234,56 (com R$ e sinal opcionais; D/C no fim em alguns bancos)
const MONEY = /([-−–]\s*)?(?:R\$\s*)?([-−–]\s*)?(\d{1,3}(?:\.\d{3})*,\d{2})(\s*[-−–]|\s+[DC]\b)?/g
const DATE_NUM = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/
const DATE_TXT = /^(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s*(?:de\s+)?(\d{4}))?\b/i
const SKIP = /\b(saldo|total|subtotal|limite|fatura anterior|pagamento m[ií]nimo|valor total)\b/i
const IN = /\b(recebid|cr[eé]dito|dep[oó]sito|estorno|rendimento|sal[aá]rio|reembolso|devolu)/i

export class PdfReadError extends Error {}

export async function parsePDF(file: File): Promise<ParsedRow[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), disableFontFace: true })
  let doc
  try {
    doc = await task.promise
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') {
      throw new PdfReadError('Esse PDF tem senha. Abra no celular, salve/imprima como PDF sem senha, ou exporte o extrato em CSV.')
    }
    throw new PdfReadError('Não consegui abrir esse PDF.')
  }

  const lines: string[] = []
  for (let p = 1; p <= Math.min(doc.numPages, 60); p++) {
    const page = await doc.getPage(p)
    const content = await page.getTextContent()
    // agrupa os pedaços de texto pela altura na página (mesma linha visual)
    const rows = new Map<number, { x: number; s: string }[]>()
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue
      const y = Math.round(item.transform[5] / 3)
      const list = rows.get(y) ?? []
      list.push({ x: item.transform[4], s: item.str })
      rows.set(y, list)
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(rows.get(y)!.sort((a, b) => a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim())
    }
  }
  await task.destroy()

  if (lines.join('').length < 20) {
    throw new PdfReadError('Esse PDF é uma imagem (foto ou digitalização), sem texto para ler. Exporte o extrato em CSV ou OFX.')
  }
  return readLines(lines)
}

/** Separada para poder ser testada sem PDF. */
export function readLines(lines: string[], today = new Date()): ParsedRow[] {
  const yearInDoc = lines.join(' ').match(/\b\d{1,2}\/\d{1,2}\/(20\d{2})\b/)?.[1]
  const baseYear = yearInDoc ? Number(yearInDoc) : today.getFullYear()
  const out: ParsedRow[] = []
  let lastDate = ''

  for (const raw of lines) {
    let line = raw
    let date = ''
    const num = line.match(DATE_NUM)
    const txt = num ? null : line.match(DATE_TXT)
    if (num) {
      const [d, m] = [Number(num[1]), Number(num[2])]
      const y = num[3] ? (num[3].length === 2 ? 2000 + Number(num[3]) : Number(num[3])) : baseYear
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) date = iso(y, m, d)
      line = line.slice(num[0].length)
    } else if (txt) {
      const m = MONTHS[txt[2].toLowerCase().slice(0, 3)]
      const d = Number(txt[1])
      const y = txt[3] ? Number(txt[3]) : baseYear
      if (m && d >= 1 && d <= 31) date = iso(y, m, d)
      line = line.slice(txt[0].length)
    }
    if (date) lastDate = date

    const money = [...line.matchAll(MONEY)]
    if (!money.length || !lastDate || SKIP.test(line)) continue

    const first = money[0]
    const value = parseBRL(first[3])
    if (value === null || value === 0) continue

    const description = line
      .slice(0, first.index)
      .replace(/R\$\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!description) continue

    const explicitMinus = Boolean(first[1] || first[2] || /[-−–]/.test(first[4] ?? '') || /D/.test(first[4] ?? ''))
    const explicitPlus = /C/.test(first[4] ?? '')
    // Sem sinal: entrada só com pista no texto (recebido, depósito...); o resto conta como gasto.
    const negative = explicitMinus ? true : explicitPlus ? false : !IN.test(description)
    out.push({ date: lastDate, description: description.slice(0, 140), amount: negative ? -Math.abs(value) : Math.abs(value) })
  }
  return out
}

function iso(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

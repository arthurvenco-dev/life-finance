import type { InvestmentType } from '@/data/types'
import { normalizeText, parseBRL } from '@/lib/format'
import { PdfReadError } from './pdf'

/**
 * Extrato de Movimentação da B3 (Área do Investidor, em PDF).
 *
 * O PDF não diz em texto se a linha é entrada ou saída: isso vem da bolinha colorida no começo da linha
 * (verde = entrada, laranja = saída). Por isso a leitura usa também os desenhos da página:
 * cada bolinha marca uma linha, e os filetes cinza em volta dela delimitam o texto dessa linha.
 */

export type B3Row = {
  date: string
  /** Entrada (compra, aplicação, provento) ou saída (venda, resgate). */
  direction: 'in' | 'out'
  movement: string
  product: string
  institution: string
  quantity: number | null
  /** Em centavos. */
  value: number | null
}

export type B3Position = {
  key: string
  name: string
  type: InvestmentType
  institution: string
  quantity: number
  /** Custo do que ainda está aplicado (preço médio), em centavos. */
  invested: number
  lastDate: string
  /** Vendido/resgatado por inteiro. */
  closed: boolean
  /** Custo do que foi vendido e quanto as vendas renderam (centavos), somando todas as vendas do período. */
  soldCost: number
  soldValue: number
}

export type B3Statement = {
  rows: B3Row[]
  positions: B3Position[]
  /** Dividendos, JCP e rendimentos recebidos no período, em centavos. */
  income: number
  /** As linhas desses proventos (uma por pagamento), para virar entradas. */
  incomeRows: B3Row[]
  period?: { from: string; to: string }
}

const GREEN = '#008750'
const ORANGE = '#cc4400'
const MONTHS: Record<string, string> = {
  janeiro: '01', fevereiro: '02', marco: '03', 'março': '03', abril: '04', maio: '05', junho: '06',
  julho: '07', agosto: '08', setembro: '09', outubro: '10', novembro: '11', dezembro: '12',
}
const DATE_HEADING = /^(\d{1,2}) de ([a-zç]+) de (\d{4})$/i

type Matrix = [number, number, number, number, number, number]
type TextBit = { x: number; y: number; w: number; s: string }
type Shape = { fill: string; x0: number; y0: number; x1: number; y1: number }
type PageData = { texts: TextBit[]; shapes: Shape[] }

const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]
const apply = (x: number, y: number, m: Matrix) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as const

type PdfjsLike = typeof import('pdfjs-dist')

/** Lê as páginas: textos com posição e formas preenchidas (bolinhas e filetes) com cor. */
export async function readB3Pages(pdfjs: PdfjsLike, data: Uint8Array): Promise<PageData[]> {
  const task = pdfjs.getDocument({ data, disableFontFace: true })
  let doc
  try {
    doc = await task.promise
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') throw new PdfReadError('Esse PDF tem senha. Baixe o extrato de novo sem senha.')
    throw new PdfReadError('Não consegui abrir esse PDF.')
  }
  const { OPS } = pdfjs
  const pages: PageData[] = []
  for (let p = 1; p <= Math.min(doc.numPages, 200); p++) {
    const page = await doc.getPage(p)
    const ops = await page.getOperatorList()
    const shapes: Shape[] = []
    let ctm: Matrix = [1, 0, 0, 1, 0, 0]
    const stack: Matrix[] = []
    let fill = ''
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i]
      const a = ops.argsArray[i]
      if (fn === OPS.save) stack.push(ctm)
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm
      else if (fn === OPS.transform) ctm = mul(ctm, a as Matrix)
      else if (fn === OPS.paintFormXObjectBegin) {
        stack.push(ctm)
        if (a?.[0]) ctm = mul(ctm, a[0] as Matrix)
      } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm
      else if (fn === OPS.setFillRGBColor) fill = String(a?.[0] ?? '').toLowerCase()
      else if (fn === OPS.constructPath) {
        const bb = a?.[2] as ArrayLike<number> | undefined
        if (!bb || bb.length < 4) continue
        const [x0, y0] = apply(bb[0], bb[1], ctm)
        const [x1, y1] = apply(bb[2], bb[3], ctm)
        shapes.push({ fill, x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) })
      }
    }
    const content = await page.getTextContent()
    const texts: TextBit[] = []
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue
      texts.push({ x: item.transform[4], y: item.transform[5], w: item.width, s: item.str.trim() })
    }
    pages.push({ texts, shapes })
  }
  await task.destroy()
  return pages
}

type Columns = { y: number; product: TextBit; institution: TextBit; quantity: TextBit; price: TextBit; value: TextBit }

function columnsAt(texts: TextBit[], y: number): Columns | undefined {
  const col = (label: RegExp) => texts.find((t) => Math.abs(t.y - y) < 8 && label.test(t.s))
  const product = col(/^Produto$/)
  const institution = col(/^Instituição$/)
  const quantity = col(/^Quantidade$/)
  const price = col(/^Preço/)
  const value = col(/^Valor da/)
  return product && institution && quantity && price && value ? { y, product, institution, quantity, price, value } : undefined
}

/** Monta as linhas a partir das páginas (separado do PDF para poder ser testado). */
export function readB3Rows(pages: PageData[]): { rows: B3Row[]; period?: { from: string; to: string } } {
  const rows: B3Row[] = []
  let date = ''
  // colunas do último cabeçalho visto: as linhas do topo de uma página continuam a tabela da anterior
  let lastCols: Columns | undefined
  let period: { from: string; to: string } | undefined
  for (const { texts, shapes } of pages) {
    const all = texts.map((t) => t.s).join(' ')
    const pm = all.match(/Data Inicial:\s*(\d{2})\/(\d{2})\/(\d{4}).*?Data Final:\s*(\d{2})\/(\d{2})\/(\d{4})/)
    if (pm && !period) period = { from: `${pm[3]}-${pm[2]}-${pm[1]}`, to: `${pm[6]}-${pm[5]}-${pm[4]}` }

    const dots = shapes
      .filter((s) => s.x1 - s.x0 < 6 && s.y1 - s.y0 < 6 && (s.fill === GREEN || s.fill === ORANGE))
      .map((s) => ({ y: (s.y0 + s.y1) / 2, direction: s.fill === GREEN ? ('in' as const) : ('out' as const) }))
      .sort((a, b) => b.y - a.y)
    const rules = shapes.filter((s) => s.x1 - s.x0 > 30 && s.y1 - s.y0 < 3).map((s) => (s.y0 + s.y1) / 2)
    const headings = texts
      .map((t) => ({ y: t.y, m: t.s.match(DATE_HEADING) }))
      .filter((h): h is { y: number; m: RegExpMatchArray } => !!h.m && !!MONTHS[h.m[2].toLowerCase()])
      .map((h) => ({ y: h.y, date: `${h.m[3]}-${MONTHS[h.m[2].toLowerCase()]}-${h.m[1].padStart(2, '0')}` }))
    const headers = texts
      .filter((t) => t.s === 'Produto')
      .map((t) => columnsAt(texts, t.y))
      .filter((c): c is Columns => !!c)
      .sort((a, b) => b.y - a.y)

    for (const dot of dots) {
      // data: o último título de data acima da linha (ou o que veio da página anterior)
      const above = headings.filter((h) => h.y > dot.y).sort((a, b) => a.y - b.y)[0]
      if (above) date = above.date
      if (!date) continue

      const top = Math.min(...rules.filter((y) => y > dot.y))
      const bottom = Math.max(...rules.filter((y) => y < dot.y))
      if (!Number.isFinite(top) || !Number.isFinite(bottom)) continue
      const cols = headers.filter((h) => h.y > dot.y).at(-1) ?? lastCols
      if (!cols) continue
      const { product, institution, quantity, price, value } = cols

      const cells = texts.filter((t) => t.y < top && t.y > bottom).sort((a, b) => b.y - a.y || a.x - b.x)
      const join = (list: TextBit[]) => list.map((t) => t.s).join(' ').replace(/\s+/g, ' ').trim()
      const qtyEnd = (quantity.x + quantity.w + price.x) / 2
      const priceEnd = (price.x + price.w + value.x) / 2
      const right = cells.filter((t) => t.x >= quantity.x - 12)
      const qtyText = join(right.filter((t) => t.x + t.w / 2 < qtyEnd))
      const valueText = join(right.filter((t) => t.x + t.w > priceEnd && t.x + t.w / 2 >= qtyEnd))

      rows.push({
        date,
        direction: dot.direction,
        movement: join(cells.filter((t) => t.x < product.x - 2)),
        product: join(cells.filter((t) => t.x >= product.x - 2 && t.x < institution.x - 2)),
        institution: join(cells.filter((t) => t.x >= institution.x - 2 && t.x < quantity.x - 12)),
        quantity: qtyText ? Number(qtyText.replace(/\./g, '').replace(',', '.')) || 0 : null,
        value: valueText.includes('-') && !/\d/.test(valueText) ? null : parseBRL(valueText.replace(/^R\$\s*/, '')),
      })
    }
    if (headers.length) lastCols = headers.at(-1)
    // um título de data no pé da página vale para as linhas do começo da próxima
    const last = headings.toSorted((a, b) => a.y - b.y)[0]
    if (last) date = last.date
  }
  return { rows, period }
}

/* ---------- Do extrato às posições ---------- */

const INCOME = /dividendo|juros sobre capital|rendimento|amortiza/i
const TRADE = /liquida|compra|venda|aplica|resgate|vencimento|cess/i

function titleCase(s: string) {
  return s
    .toLowerCase()
    .replace(/(s\/a|s\.a\.?|ltda)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())
    .replace(/ (De|Da|Do|Dos|Das|E) /g, (w) => w.toLowerCase())
    .replace(/^Bb /, 'BB ')
}

/** Identifica o ativo: código + nome para a aba + tipo. */
export function identifyAsset(product: string, institution: string): { key: string; name: string; type: InvestmentType } | null {
  const p = product.replace(/\s+/g, ' ').trim()
  const ticker = p.match(/^([A-Z]{4}\d{1,2}[A-Z]?)\s*-\s*(.*)$/)
  if (ticker) {
    const fii = /\bFII\b|IMOB/i.test(ticker[2])
    return { key: ticker[1], name: ticker[1], type: fii ? 'fii' : 'acao' }
  }
  const fixed = p.match(/^(CDB|LCI|LCA|CRI|CRA|LC|RDB|LF|DEB\w*)\s*-\s*([A-Z0-9]{6,})(?:\s*-\s*(.+))?$/i)
  if (fixed) {
    const kind = fixed[1].toUpperCase()
    const issuer = titleCase(fixed[3] ?? institution)
    return { key: fixed[2].toUpperCase(), name: `${kind} ${issuer} (${fixed[2].toUpperCase()})`, type: 'renda_fixa' }
  }
  if (/^tesouro/i.test(p)) return { key: p.toUpperCase(), name: p.replace(/\s+/g, ' '), type: 'tesouro' }
  const coe = p.match(/([A-Z0-9]{8,})\s*-\s*COE\b/i)
  if (coe) return { key: coe[1].toUpperCase(), name: `COE (${coe[1].toUpperCase()})`, type: 'outro' }
  return null
}

/**
 * Posição de cada ativo, do mais antigo ao mais novo: compra/aplicação soma, venda/resgate tira pelo preço médio.
 * A B3 às vezes repete a mesma operação com dois nomes de produto (emissor e distribuidor): conta uma vez só.
 */
export function buildB3Positions(rows: B3Row[]): { positions: B3Position[]; income: number; incomeRows: B3Row[] } {
  const chronological = rows.map((r, i) => ({ r, i })).sort((a, b) => a.r.date.localeCompare(b.r.date) || b.i - a.i)
  const seen = new Set<string>()
  const book = new Map<string, B3Position>()
  let income = 0
  const incomeRows: B3Row[] = []

  // última venda/resgate de cada ativo (para saber se um resgate de renda fixa encerra a posição)
  const lastOut = new Map<string, B3Row>()
  for (const { r } of chronological) {
    if (r.direction !== 'out' || INCOME.test(r.movement) || !TRADE.test(r.movement) || !r.value || !r.quantity) continue
    const a = identifyAsset(r.product, r.institution)
    if (a) lastOut.set(a.key, r)
  }

  for (const { r } of chronological) {
    if (INCOME.test(r.movement)) {
      if (r.direction === 'in' && r.value) {
        // mesmo provento repetido com o nome do emissor e do distribuidor: conta uma vez
        const k = `${r.date}|${identifyAsset(r.product, r.institution)?.key ?? normalizeText(r.product)}|${r.value}`
        if (!seen.has(k)) {
          seen.add(k)
          income += r.value
          incomeRows.push(r)
        }
      }
      continue
    }
    if (!TRADE.test(r.movement) || !r.value || !r.quantity) continue
    const asset = identifyAsset(r.product, r.institution)
    if (!asset) continue
    const dup = `${r.date}|${asset.key}|${r.quantity}|${r.direction}|${Math.round(r.value / 10)}`
    if (seen.has(dup)) continue
    seen.add(dup)

    const pos =
      book.get(asset.key) ??
      ({ key: asset.key, name: asset.name, type: asset.type, institution: titleCase(r.institution), quantity: 0, invested: 0, lastDate: r.date, closed: false, soldCost: 0, soldValue: 0 } satisfies B3Position)
    if (r.direction === 'in') {
      pos.quantity += r.quantity
      pos.invested += r.value
    } else if (pos.quantity > 0) {
      // Renda fixa: a cota valoriza, então o último resgate que cobre todo o custo é resgate total mesmo com menos cotas.
      const fullRedeem = (pos.type === 'renda_fixa' || pos.type === 'tesouro') && lastOut.get(asset.key) === r && r.value >= pos.invested
      const sold = fullRedeem ? pos.quantity : Math.min(r.quantity, pos.quantity)
      const cost = Math.round((pos.invested * sold) / pos.quantity)
      pos.invested -= cost
      pos.soldCost += cost
      // venda maior que a posição (compra antes do período): só a parte conhecida conta
      pos.soldValue += fullRedeem ? r.value : Math.round((r.value * sold) / r.quantity)
      pos.quantity -= sold
    } else {
      continue // venda de algo comprado antes do período do extrato
    }
    pos.lastDate = r.date
    pos.closed = pos.quantity <= 1e-9
    if (pos.closed) pos.invested = 0
    book.set(asset.key, pos)
  }
  const positions = [...book.values()].toSorted((a, b) => Number(a.closed) - Number(b.closed) || b.invested - a.invested)
  return { positions, income, incomeRows }
}

/** Lê o PDF da B3 no navegador. */
export async function parseB3PDF(file: File): Promise<B3Statement> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const pages = await readB3Pages(pdfjs, new Uint8Array(await file.arrayBuffer()))
  if (!pages.some((p) => p.texts.some((t) => /Extrato de Movimenta/i.test(t.s)))) {
    throw new PdfReadError('Esse PDF não parece um Extrato de Movimentação da B3. Baixe em investidor.b3.com.br → Extratos → Movimentação.')
  }
  const { rows, period } = readB3Rows(pages)
  if (rows.length === 0) throw new PdfReadError('Não encontrei movimentações nesse extrato.')
  return { rows, period, ...buildB3Positions(rows) }
}

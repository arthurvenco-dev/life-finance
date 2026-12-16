const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Valores são guardados em centavos (inteiros). */
export function formatBRL(cents: number) {
  return brl.format(cents / 100).replace(/\u00a0/g, ' ')
}

export function formatSigned(cents: number, type: 'receita' | 'despesa') {
  return `${type === 'receita' ? '+' : '−'} ${formatBRL(Math.abs(cents))}`
}

const THOUSANDS = /^\d{1,3}(\.\d{3})+$/

/** Converte "1.234,56", "1234.56", "-54,9", "R$ 10" em centavos. */
export function parseBRL(input: string): number | null {
  let s = input.replace(/R\$|\s|\u00a0/g, '').trim()
  if (!s) return null
  let negative = false
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true
    s = s.slice(1, -1)
  }
  if (s.startsWith('-')) {
    negative = !negative
    s = s.slice(1)
  } else if (s.startsWith('+')) s = s.slice(1)
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (THOUSANDS.test(s)) {
    s = s.replace(/\./g, '')
  }
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  const cents = Math.round(n * 100)
  return negative ? -cents : cents
}

/** Data local no formato YYYY-MM-DD. */
export function toISODate(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayISO() {
  return toISODate(new Date())
}

/** Chave de mês: YYYY-MM */
export function monthOf(isoDate: string) {
  return isoDate.slice(0, 7)
}

export function currentMonth() {
  return monthOf(todayISO())
}

export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

export function monthShort(month: string) {
  return MONTHS[Number(month.slice(5, 7)) - 1].slice(0, 3)
}

export function dayMonth(isoDate: string) {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`
}

export function formatDateLong(isoDate: string) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
}

export function daysInMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** Data de vencimento de um dia fixo dentro do mês (dia 31 vira o último dia). */
export function dueDate(month: string, day: number) {
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`
}

export function daysBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

/** Normaliza texto para comparação: sem acento, minúsculo, só letras e números. */
export function normalizeText(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function percent(part: number, total: number) {
  if (total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((part / total) * 100)))
}

/** Centavos para o texto de um campo de valor: 150000 → "1.500,00" */
export function centsToInput(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Converte qualquer cor #rrggbb no cinza de mesma luminosidade (o app é preto e branco). */
export function monoColor(hex: string | undefined) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '')
  if (!m) return 'var(--lf-muted)'
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16))
  // Luminância espalhada entre 70 e 240 para os cinzas não sumirem no preto.
  const l = Math.round(70 + ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * 170)
  return `color-mix(in oklab, rgb(${l}, ${l}, ${l}) 82%, var(--lf-category-tint))`
}

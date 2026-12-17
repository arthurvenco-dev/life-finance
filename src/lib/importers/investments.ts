import type { InvestmentType } from '@/data/types'
import { normalizeText } from '@/lib/format'

/** Investimento reconhecido numa linha do extrato. */
export interface DetectedInvestment {
  type: InvestmentType
  /** Nome do investimento na aba Investimentos (ex.: "CDB", "Tesouro Direto"). */
  name: string
}

/**
 * Regras em ordem: a primeira que bate vence, então as mais específicas vêm antes.
 * O texto já chega normalizado (minúsculo, sem acento, só letras, números e espaços),
 * e cada termo é procurado como palavra inteira para não confundir "acao" com "doacao".
 */
const RULES: { pattern: RegExp; type: InvestmentType; name: string }[] = [
  // Ativos internacionais e câmbio
  {
    pattern:
      /\b(moeda estrangeira|cambio|compra (de )?(dolar|dolares|euro|euros|moeda)|dolar|dolares|euro|euros|usd|eur|bdr|bdrs|stocks?|etf internacional|conta global|nomad|avenue|wise|ativos? internaciona(l|is)|remessa internacional)\b/,
    type: 'internacional',
    name: 'Ativos internacionais',
  },
  // Tesouro Direto
  { pattern: /\b(tesouro|selic|ipca|prefixado|ntn ?b|ltn)\b/, type: 'tesouro', name: 'Tesouro Direto' },
  // Renda fixa: cada título com o próprio nome
  { pattern: /\bcdb\b/, type: 'renda_fixa', name: 'CDB' },
  { pattern: /\blci\b/, type: 'renda_fixa', name: 'LCI' },
  { pattern: /\blca\b/, type: 'renda_fixa', name: 'LCA' },
  { pattern: /\b(cri|cra)\b/, type: 'renda_fixa', name: 'CRI/CRA' },
  { pattern: /\bdebentures?\b/, type: 'renda_fixa', name: 'Debêntures' },
  { pattern: /\brdb\b/, type: 'renda_fixa', name: 'RDB' },
  { pattern: /\b(lc|letra de cambio)\b/, type: 'renda_fixa', name: 'Letra de câmbio' },
  { pattern: /\bpoupanca\b/, type: 'renda_fixa', name: 'Poupança' },
  // Renda variável
  { pattern: /\b(fii|fiis|fundos? imobiliarios?)\b/, type: 'fii', name: 'FIIs' },
  { pattern: /\b(acao|acoes|b3|bovespa|home broker|corretora)\b/, type: 'acao', name: 'Ações' },
  { pattern: /\b(bitcoin|btc|ethereum|eth|cripto|criptomoedas?|usdt)\b/, type: 'cripto', name: 'Cripto' },
  { pattern: /\b(previdencia|pgbl|vgbl)\b/, type: 'previdencia', name: 'Previdência' },
  { pattern: /\b(fundos? de investimentos?|fic|fim|multimercado)\b/, type: 'fundo', name: 'Fundos' },
  // Genérico: aplicação ou resgate sem dizer em quê
  { pattern: /\b(aplicacao|aplic|aplicacoes|resgate|resg|investimentos?|invest)\b/, type: 'outro', name: 'Aplicações' },
]

/** Reconhece investimento pela descrição do extrato. */
export function detectInvestment(description: string): DetectedInvestment | null {
  const text = normalizeText(description)
  if (!text) return null
  for (const r of RULES) if (r.pattern.test(text)) return { type: r.type, name: r.name }
  return null
}

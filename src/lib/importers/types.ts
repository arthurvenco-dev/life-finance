export interface ParsedRow {
  date: string
  description: string
  /** centavos com sinal: negativo = despesa */
  amount: number
  fitId?: string
}

export interface ParsedStatement {
  rows: ParsedRow[]
  bankBalance?: { value: number; date: string }
}

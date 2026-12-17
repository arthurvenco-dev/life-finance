import type { UserId } from '@/config/users'

export type TxType = 'receita' | 'despesa'
export type TxSource = 'manual' | 'ofx' | 'csv' | 'openfinance'

/** Todos os valores monetários em centavos. */
export interface Account {
  id: string
  ownerId: UserId
  name: string
  initialBalance: number
  /** Saldo informado pelo banco no último OFX importado. */
  bankBalance?: { value: number; date: string }
}

export interface Category {
  id: string
  name: string
  color: string
  /** Limite de gastos por mês (orçamento); vazio = sem limite. */
  budget?: number
}

export interface Transaction {
  id: string
  type: TxType
  amount: number
  date: string
  categoryId: string
  description: string
  accountId: string
  ownerId: UserId
  source: TxSource
  /** Identificador do OFX, para deduplicação. */
  fitId?: string
  /** data + valor + descrição normalizada, para deduplicação de CSV. */
  importKey?: string
  /** Recorrente que este lançamento quita. */
  recurringId?: string
  /**
   * Investimento ligado. Despesa = aplicação: conta como saída e no saldo, e soma na aba Investimentos.
   * Receita = resgate: conta como entrada normalmente.
   */
  investmentId?: string
  createdAt: number
}

export interface Recurring {
  id: string
  name: string
  type: TxType
  amount: number
  day: number
  accountId: string
  ownerId: UserId
  categoryId: string
}

export interface Goal {
  id: string
  name: string
  ownerId: UserId
  target: number
  deadline?: string
}

export interface Contribution {
  id: string
  goalId: string
  amount: number
  date: string
  accountId: string
  ownerId: UserId
}

export type InvestmentType = 'renda_fixa' | 'tesouro' | 'fundo' | 'acao' | 'fii' | 'cripto' | 'previdencia' | 'internacional' | 'outro'

export interface Investment {
  id: string
  ownerId: UserId
  name: string
  type: InvestmentType
  institution: string
  /** Quanto foi aplicado (opcional). */
  invested?: number
  /** Valor atual. */
  balance: number
  /** Data em que o valor atual foi conferido. */
  balanceDate: string
  source: 'manual' | 'openfinance'
  externalId?: string
  /** Vendido/resgatado por inteiro: data e valor da venda. O valor atual fica 0 e o resultado é soldValue − invested. */
  soldDate?: string
  soldValue?: number
}

/** Regra aprendida com correções: descrição normalizada contém `pattern` → categoria. */
export interface CategoryRule {
  pattern: string
  categoryId: string
}

export interface DB {
  version: 2
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  recurrings: Recurring[]
  goals: Goal[]
  contributions: Contribution[]
  rules: CategoryRule[]
  investments: Investment[]
}

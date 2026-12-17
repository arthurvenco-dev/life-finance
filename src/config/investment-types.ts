import type { InvestmentType } from '@/data/types'

export const INVESTMENT_TYPES: Record<InvestmentType, string> = {
  renda_fixa: 'Renda fixa',
  tesouro: 'Tesouro Direto',
  fundo: 'Fundo',
  acao: 'Ações',
  fii: 'FII',
  cripto: 'Cripto',
  previdencia: 'Previdência',
  internacional: 'Ativos internacionais',
  outro: 'Outro',
}

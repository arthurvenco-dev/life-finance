import type { LucideIcon } from 'lucide-react'
import { ChartPie, Landmark, LayoutDashboard, ReceiptText, Repeat, Tags, Target, TrendingUp } from 'lucide-react'

/**
 * Abas do app, na ordem do menu (lateral no computador, barra inferior e "Mais" no celular).
 */
export type TabId = 'inicio' | 'lancamentos' | 'recorrentes' | 'relatorios' | 'metas' | 'investimentos' | 'contas' | 'categorias'

export interface TabConfig {
  id: TabId
  name: string
  path: string
  icon: LucideIcon
}

export const TABS: readonly TabConfig[] = [
  { id: 'inicio', name: 'Início', path: '/', icon: LayoutDashboard },
  { id: 'lancamentos', name: 'Lançamentos', path: '/lancamentos', icon: ReceiptText },
  { id: 'recorrentes', name: 'Recorrentes', path: '/recorrentes', icon: Repeat },
  { id: 'relatorios', name: 'Relatórios', path: '/relatorios', icon: ChartPie },
  { id: 'metas', name: 'Metas', path: '/metas', icon: Target },
  { id: 'investimentos', name: 'Investimentos', path: '/investimentos', icon: TrendingUp },
  { id: 'contas', name: 'Gastos', path: '/contas', icon: Landmark },
  { id: 'categorias', name: 'Categorias', path: '/categorias', icon: Tags },
]

/** Todas as abas menos o Início (cada uma tem sua rota). */
export const RAYS = TABS.filter((t) => t.path !== '/')


export function tabByPath(pathname: string) {
  return TABS.find((t) => t.path !== '/' && pathname.startsWith(t.path)) ?? TABS[0]
}

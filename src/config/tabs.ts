import type { LucideIcon } from 'lucide-react'
import { ChartPie, Landmark, Orbit, ReceiptText, Repeat, Tags, Target, TrendingUp } from 'lucide-react'

/**
 * Abas do app. A ordem define a numeração do HUD (01 / 08) e a ordem dos raios.
 * Cada aba exceto o Início vira um raio saindo do buraco negro.
 */
export type TabId = 'inicio' | 'lancamentos' | 'recorrentes' | 'relatorios' | 'metas' | 'investimentos' | 'contas' | 'categorias'

export interface TabConfig {
  id: TabId
  name: string
  path: string
  icon: LucideIcon
}

export const TABS: readonly TabConfig[] = [
  { id: 'inicio', name: 'Início', path: '/', icon: Orbit },
  { id: 'lancamentos', name: 'Lançamentos', path: '/lancamentos', icon: ReceiptText },
  { id: 'recorrentes', name: 'Recorrentes', path: '/recorrentes', icon: Repeat },
  { id: 'relatorios', name: 'Relatórios', path: '/relatorios', icon: ChartPie },
  { id: 'metas', name: 'Metas', path: '/metas', icon: Target },
  { id: 'investimentos', name: 'Investimentos', path: '/investimentos', icon: TrendingUp },
  { id: 'contas', name: 'Gastos', path: '/contas', icon: Landmark },
  { id: 'categorias', name: 'Categorias', path: '/categorias', icon: Tags },
]

/** Raios = todas as abas menos o Início. */
export const RAYS = TABS.filter((t) => t.path !== '/')

/** Número da funcionalidade (01 = Lançamentos); o Início não conta. */
export function tabNumber(tab: TabConfig) {
  return String(Math.max(1, RAYS.findIndex((r) => r.id === tab.id) + 1)).padStart(2, '0')
}

export const TAB_COUNT = String(RAYS.length).padStart(2, '0')

export function tabByPath(pathname: string) {
  return TABS.find((t) => t.path !== '/' && pathname.startsWith(t.path)) ?? TABS[0]
}

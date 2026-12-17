import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { QuickEntryProvider } from '@/components/forms/quick-entry'
import { RAYS } from '@/config/tabs'
import { useIsDesktop } from '@/hooks/use-media-query'
import { useTheme } from '@/hooks/use-theme'
import { DesktopChrome, MobileHeader, MobileTabBar } from './app-nav'
import { BlackHole } from './black-hole'

// Páginas carregadas sob demanda (o painel e Relatórios trazem o recharts, Lançamentos o importador).
const HomePage = lazy(() => import('@/pages/home'))
const TransactionsPage = lazy(() => import('@/pages/transactions'))
const ReportsPage = lazy(() => import('@/pages/reports'))
const GoalsPage = lazy(() => import('@/pages/goals'))
const AccountsPage = lazy(() => import('@/pages/accounts'))
const InvestmentsPage = lazy(() => import('@/pages/investments'))
const RecurringsPage = lazy(() => import('@/pages/recurrings'))
const CategoriesPage = lazy(() => import('@/pages/categories'))

const PAGES = {
  lancamentos: TransactionsPage,
  recorrentes: RecurringsPage,
  categorias: CategoriesPage,
  relatorios: ReportsPage,
  metas: GoalsPage,
  investimentos: InvestmentsPage,
  contas: AccountsPage,
} as const

/** Estrutura do app logado: no computador, cantos fixos (menu, perfil, novo lançamento, mês); no celular, topo e barra inferior. */
export function Shell() {
  const location = useLocation()
  const isDesktop = useIsDesktop()
  const isHome = location.pathname === '/'
  // fundo de manchas (Vidro) fica parado atrás de tudo; a gravura rola com o Início no celular
  const raysHome = useTheme().home !== 'panel'

  // Cada tela começa do topo.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <QuickEntryProvider>
      {/* A gravura aparece inteira no Início (no celular, rola junto com a página); nas funções fica escurecida e desfocada. */}
      <BlackHole layout={isDesktop ? 'desktop' : 'mobile'} dim={!isHome} scrolls={!isDesktop && isHome && raysHome} />
      {isDesktop ? <DesktopChrome isHome={isHome} /> : <MobileHeader />}
      <Suspense fallback={null}>
        <Routes>
          <Route index element={<HomePage />} />
          {RAYS.map((r) => {
            const Page = PAGES[r.id as keyof typeof PAGES]
            return <Route key={r.id} path={`${r.path}/*`} element={<Page />} />
          })}
          <Route path="*" element={<HomePage />} />
        </Routes>
      </Suspense>
      {isDesktop ? null : <MobileTabBar />}
    </QuickEntryProvider>
  )
}

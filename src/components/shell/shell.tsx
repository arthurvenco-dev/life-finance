import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Route, Routes, useLocation, useNavigate } from 'react-router'
import { QuickEntryProvider } from '@/components/forms/quick-entry'
import { useQuickEntry } from '@/components/forms/quick-entry-context'
import { Button } from '@/components/ui/button'
import { RAYS, tabByPath } from '@/config/tabs'
import { useIsDesktop, useReducedMotion } from '@/hooks/use-media-query'
import HomePage from '@/pages/home'
import { BlackHole } from './black-hole'
import { Frame } from './frame'
import { NavContext, type NavPhase, type NavValue } from './nav'

// Abas carregadas sob demanda (Relatórios traz o recharts, Lançamentos o importador).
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

function cssMs(name: string) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0
}

export function Shell() {
  const location = useLocation()
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()
  const reduced = useReducedMotion()
  const isHome = location.pathname === '/'
  const currentTab = tabByPath(location.pathname)

  // No celular a página rola inteira: cada tela começa do topo.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  // Começa no raio do meio (como no mockup) ou no da aba aberta.
  const [selected, setSelected] = useState(() => {
    const i = RAYS.findIndex((r) => r.id === currentTab.id)
    return i >= 0 ? i : 1
  })
  const [phase, setPhase] = useState<NavPhase>('idle')
  const [launching, setLaunching] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const launch = useCallback(
    (i: number) => {
      setSelected(i)
      if (reduced) {
        navigate(RAYS[i].path)
        return
      }
      setPhase('launching')
      setLaunching(i)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        navigate(RAYS[i].path)
        setPhase('idle')
        setLaunching(null)
      }, cssMs('--lf-dur-launch'))
    },
    [navigate, reduced],
  )

  const back = useCallback(() => {
    const from = RAYS.findIndex((r) => r.id === tabByPath(window.location.pathname).id)
    if (from >= 0) setSelected(from)
    if (reduced) {
      navigate('/')
      return
    }
    setPhase('leaving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      navigate('/', { state: { from } })
      setPhase('idle')
    }, cssMs('--lf-dur-page') * 0.8)
  }, [navigate, reduced])

  const nav = useMemo<NavValue>(
    () => ({ selected, setSelected, phase, launching, launch, back }),
    [selected, phase, launching, launch, back],
  )

  // No Início o HUD mostra o raio em destaque; nas abas, a aba aberta.
  const hudTab = isHome ? RAYS[selected] : currentTab
  const layout = isDesktop ? 'desktop' : 'mobile'

  return (
    <NavContext value={nav}>
      <QuickEntryProvider>
        <BlackHole layout={layout} dim={!isHome || phase === 'launching'} scrolls={!isDesktop && isHome} />
        <Frame tab={hudTab} isDesktop={isDesktop} />
        <Suspense fallback={null}>
          <Routes>
            <Route index element={<HomePage layout={layout} />} />
            {RAYS.map((r) => {
              const Page = PAGES[r.id as keyof typeof PAGES]
              return <Route key={r.id} path={`${r.path}/*`} element={<Page />} />
            })}
            <Route path="*" element={<HomePage layout={layout} />} />
          </Routes>
        </Suspense>
        <Fab />
      </QuickEntryProvider>
    </NavContext>
  )
}

function Fab() {
  const openEntry = useQuickEntry()
  return (
    <Button
      aria-label="Novo lançamento"
      onClick={() => openEntry()}
      className="fixed right-(--lf-gutter) bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 size-12 rounded-full shadow-(--lf-glow-fab) hover:bg-primary/90 lg:right-auto lg:left-(--lf-gutter) lg:bottom-[calc((var(--lf-frame-bottom)-2.75rem)/2)] lg:size-11 [&_svg:not([class*='size-'])]:size-6"
    >
      <Plus />
    </Button>
  )
}

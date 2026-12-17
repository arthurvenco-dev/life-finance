import { lazy, Suspense, useState } from 'react'
import { Ellipsis, Menu, Plus, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'
import { useQuickEntry } from '@/components/forms/quick-entry-context'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { TABS, tabByPath, type TabConfig } from '@/config/tabs'
import { useTheme } from '@/hooks/use-theme'
import { cn } from '@/lib/utils'
import { MonthSwitch, UserMenu } from './user-menu'

// o painel (com o gráfico) só carrega quando o menu abre
const Dashboard = lazy(() => import('@/components/home/dashboard').then((m) => ({ default: m.Dashboard })))

function Brand({ className }: { className?: string }) {
  return (
    <span className={cn('brand text-xs', className)}>
      life<span className="text-signal">·</span>finance
    </span>
  )
}

function isActive(tab: TabConfig, pathname: string) {
  return tab.path === '/' ? pathname === '/' : pathname.startsWith(tab.path)
}

/**
 * Computador: menu no canto superior esquerdo (nas funções), perfil no superior direito,
 * "Novo lançamento" no inferior esquerdo e o mês no inferior direito.
 */
export function DesktopChrome({ isHome }: { isHome: boolean }) {
  const { pathname } = useLocation()
  const openEntry = useQuickEntry()
  // a home em painel já tem o botão grande de lançamento
  const panelHome = useTheme().home === 'panel'
  const hideFab = isHome && panelHome
  return (
    <>
      <header className={cn('fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between gap-6 px-(--lf-gutter)', !isHome && 'lf-bar border-b')}>
        <div className="flex min-w-0 items-center gap-4">
          <DesktopMenu pathname={pathname} />
          <NavLink to="/" className="shrink-0 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Brand className="text-[13px]" />
          </NavLink>
        </div>
        <UserMenu align="end" />
      </header>

      {hideFab ? null : (
        <div className="fixed bottom-4 left-(--lf-gutter) z-30">
          <Button onClick={() => openEntry()} className="shadow-(--lf-glow-fab)">
            <Plus data-icon="inline-start" />
            Novo lançamento
          </Button>
        </div>
      )}
      <div className="fixed right-(--lf-gutter) bottom-4 z-30 lf-bar flex h-9 items-center rounded-full px-2">
        <MonthSwitch />
      </div>
    </>
  )
}

/**
 * Computador: o ícone ☰ no canto superior esquerdo abre e fecha uma gaveta com o painel do mês
 * (indicadores, gráfico, recorrentes e metas) e todas as funções.
 */
function DesktopMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  // no tema com Início em painel, o painel já está na home: a gaveta fica só com as funções
  const panelHome = useTheme().home === 'panel'
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="icon" aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <Menu />
      </Button>
      <SheetContent side="left" showCloseButton={false} className="w-[400px] gap-0 bg-(--lf-glass-strong) p-0 backdrop-blur-xl sm:max-w-[400px]">
        <div className="flex h-14 shrink-0 items-center gap-4 border-b border-line px-(--lf-gutter)">
          <SheetClose render={<Button variant="ghost" size="icon" aria-label="Fechar menu" />}>
            <X />
          </SheetClose>
          <SheetTitle className="font-normal">
            <Brand className="text-[13px]" />
          </SheetTitle>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 [scrollbar-width:thin]">
          <nav aria-label="Funcionalidades" className="mb-5 grid grid-cols-2 gap-1">
            {TABS.map((t) => {
              const active = isActive(t, pathname)
              return (
                <NavLink
                  key={t.id}
                  to={t.path}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'lf-nav-item flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground',
                    active && 'bg-foreground/8 text-foreground',
                  )}
                >
                  <t.icon className={cn('size-4 shrink-0', active && 'text-signal')} />
                  {t.name}
                </NavLink>
              )
            })}
          </nav>
          {panelHome ? null : (
            <Suspense fallback={null}>
              <Dashboard column />
            </Suspense>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** Celular: topo com marca, mês e perfil. */
export function MobileHeader() {
  const { pathname } = useLocation()
  const tab = tabByPath(pathname)
  return (
    <header className="fixed inset-x-0 top-0 z-30 lf-bar border-b pt-[env(safe-area-inset-top)]">
      <div className="flex h-12 items-center justify-between gap-2 px-4">
        <Brand />
        <span className="sr-only">{tab.name}</span>
        <div className="flex items-center gap-1 [--lf-hud-tracking:0.14em]">
          <MonthSwitch compact />
          <UserMenu align="end" compact />
        </div>
      </div>
    </header>
  )
}

const BAR_MAIN = ['inicio', 'lancamentos', 'relatorios'] as const

/** Celular: barra inferior com o essencial, o "+" no meio e o resto em "Mais". */
export function MobileTabBar() {
  const { pathname } = useLocation()
  const openEntry = useQuickEntry()
  const [moreOpen, setMoreOpen] = useState(false)
  const main = BAR_MAIN.map((id) => TABS.find((t) => t.id === id)!)
  const more = TABS.filter((t) => !(BAR_MAIN as readonly string[]).includes(t.id))
  const moreActive = more.some((t) => isActive(t, pathname))

  const item = (t: TabConfig) => {
    const active = isActive(t, pathname)
    return (
      <NavLink
        key={t.id}
        to={t.path}
        aria-current={active ? 'page' : undefined}
        className={cn('lf-nav-item flex flex-1 flex-col items-center gap-1 py-2 text-[10.5px] text-muted-foreground', active && 'text-foreground')}
      >
        <t.icon className={cn('size-5', active && 'text-signal')} />
        {t.name}
      </NavLink>
    )
  }

  return (
    <>
      <nav aria-label="Funcionalidades" className="fixed inset-x-0 bottom-0 z-30 flex items-end lf-bar border-t px-1 pb-[env(safe-area-inset-bottom)]">
        {item(main[0])}
        {item(main[1])}
        <div className="flex flex-1 justify-center pb-1.5">
          <Button aria-label="Novo lançamento" onClick={() => openEntry()} className="size-12 -translate-y-3 rounded-full shadow-(--lf-glow-fab)">
            <Plus className="size-6" />
          </Button>
        </div>
        {item(main[2])}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          className={cn('lf-nav-item flex flex-1 flex-col items-center gap-1 py-2 text-[10.5px] text-muted-foreground', moreActive && 'text-foreground')}
        >
          <Ellipsis className={cn('size-5', moreActive && 'text-signal')} />
          Mais
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle>Mais funcionalidades</SheetTitle>
          </SheetHeader>
          <nav aria-label="Mais funcionalidades" className="grid grid-cols-3 gap-2 px-4">
            {more.map((t) => {
              const active = isActive(t, pathname)
              return (
                <NavLink
                  key={t.id}
                  to={t.path}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'lf-nav-item flex flex-col items-center gap-2 rounded-xl border border-line px-2 py-4 text-xs text-muted-foreground',
                    active && 'border-signal/40 text-foreground',
                  )}
                >
                  <t.icon className={cn('size-5', active && 'text-signal')} />
                  {t.name}
                </NavLink>
              )
            })}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  )
}

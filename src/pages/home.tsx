import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Dashboard } from '@/components/home/dashboard'
import { PanelHome } from '@/components/home/panel-home'
import { Rays } from '@/components/home/rays'
import { RAYS } from '@/config/tabs'
import { stageOf } from '@/config/themes'
import { useIsDesktop, useReducedMotion } from '@/hooks/use-media-query'
import { useTheme } from '@/hooks/use-theme'

const LABELS = RAYS.map((r) => r.name)

// Raio em destaque: lembrado entre as visitas ao Início.
let lastSelected = 3 // começa no raio do meio

/**
 * Início: a gravura com o seletor giratório e o painel.
 * Computador: só a gravura e os raios (o painel fica no menu ☰). Celular: raios em cima e o painel embaixo, rolando a página.
 */
export default function HomePage() {
  const theme = useTheme()
  return theme.home === 'panel' ? <PanelHome /> : <RaysHome />
}

function RaysHome() {
  const isDesktop = useIsDesktop()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const [selected, setSelected] = useState(lastSelected)
  const [launching, setLaunching] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  // No celular o painel começa logo abaixo do rótulo mais baixo dos raios (origem + comprimento, como em rayLength).
  const cy = stageOf(useTheme(), 'mobile').cy
  const cardsTop = `calc(${(cy * 100).toFixed(1)}svh + max(140px, min(25svh, 230px, 62vw)) + 76px)`

  const select = (i: number) => {
    lastSelected = i
    setSelected(i)
  }
  const open = (i: number) => {
    select(i)
    if (reduced) return navigate(RAYS[i].path)
    // o raio se estende e então a função abre
    setLaunching(i)
    const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lf-dur-launch')) || 0
    timer.current = window.setTimeout(() => navigate(RAYS[i].path), ms)
  }

  const rays = (
    <Rays
      key={isDesktop ? 'desktop' : 'mobile'}
      layout={isDesktop ? 'desktop' : 'mobile'}
      labels={LABELS}
      selected={selected}
      launching={launching}
      retractFrom={null}
      onSelect={select}
      onOpen={open}
    />
  )

  const nav = (
    <nav aria-label="Funções no seletor" className="sr-only">
      <ul>
        {RAYS.map((r, i) => (
          <li key={r.id}>
            <button type="button" onClick={() => open(i)}>
              {r.name}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )

  if (!isDesktop) {
    return (
      // flow-root: a margem dos cartões não vaza para cima e não empurra os raios
      <main className="relative z-10 flow-root min-h-svh pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <h1 className="sr-only">Início</h1>
        <div className="absolute inset-x-0 top-0 h-svh">{rays}</div>
        {nav}
        <section aria-label="Resumo" className="relative mx-4" style={{ marginTop: cardsTop }}>
          <Dashboard />
        </section>
      </main>
    )
  }

  return (
    <main className="fixed inset-0 z-10">
      <h1 className="sr-only">Início</h1>
      {rays}

      {nav}
    </main>
  )
}

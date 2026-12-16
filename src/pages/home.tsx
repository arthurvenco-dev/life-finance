import { useLocation } from 'react-router'
import { Rays } from '@/components/home/rays'
import { SummaryCards } from '@/components/home/summary-cards'
import { useNav } from '@/components/shell/nav'
import type { StageLayout } from '@/config/background'
import { RAYS } from '@/config/tabs'
import { stageOf } from '@/config/themes'
import { useTheme } from '@/hooks/use-theme'

const LABELS = RAYS.map((r) => r.name)

export default function HomePage({ layout }: { layout: StageLayout }) {
  const { selected, setSelected, launch, launching } = useNav()
  const location = useLocation()
  const from = (location.state as { from?: number } | null)?.from
  const retractFrom = typeof from === 'number' && from >= 0 ? from : null
  const isDesktop = layout === 'desktop'
  // No celular os cartões começam logo abaixo do rótulo mais baixo dos raios
  // (origem cy + comprimento do raio, como em rayLength) e nunca por cima deles.
  const cy = stageOf(useTheme(), 'mobile').cy
  const cardsTop = `calc(${(cy * 100).toFixed(1)}svh + max(140px, min(25svh, 230px, 62vw)) + 76px)`

  return (
    <main className={isDesktop ? 'fixed inset-0 z-10' : 'relative z-10 flow-root min-h-svh'}>
      <h1 className="sr-only">Início</h1>
      {/* No celular a imagem e os raios rolam junto com a página; os cartões vêm logo abaixo */}
      <div className={isDesktop ? 'contents' : 'absolute inset-x-0 top-0 h-svh'}>
      <Rays
        key={layout}
        layout={layout}
        labels={LABELS}
        selected={selected}
        launching={launching}
        retractFrom={retractFrom}
        onSelect={setSelected}
        onOpen={launch}
      />
      </div>

      {/* Navegação equivalente para leitores de tela */}
      <nav aria-label="Abas" className="sr-only">
        <ul>
          {RAYS.map((r, i) => (
            <li key={r.id}>
              <button type="button" onClick={() => launch(i)}>
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div
        className="hud pointer-events-none absolute left-1/2 -translate-x-1/2 text-[9px] text-faint opacity-0 transition-opacity peer-focus-visible:opacity-100 lg:bottom-[calc(var(--lf-frame-bottom)+1.25rem)] max-lg:top-[calc(var(--lf-frame-top)+3.5rem)]"
      >
        ← → girar · enter abrir
      </div>

      {isDesktop ? (
        <>
          <section
            aria-label="Resumo"
            className="absolute top-[calc(var(--lf-frame-top)+28px)] left-(--lf-gutter) w-[280px] max-h-[calc(100svh-var(--lf-frame-top)-var(--lf-frame-bottom)-56px)] overflow-y-auto"
          >
            <SummaryCards compact={false} />
          </section>
        </>
      ) : (
        <section aria-label="Resumo" className="relative mx-[22px] pb-24" style={{ marginTop: cardsTop }}>
          <SummaryCards compact />
        </section>
      )}
    </main>
  )
}

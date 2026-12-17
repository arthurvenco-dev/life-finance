/** Raios do halo (o mesmo desenho do ícone do app), em graus a partir do topo. */
const RAYS = Array.from({ length: 16 }, (_, i) => i * 22.5)

/**
 * Tela de carregamento: o halo do ícone, com os raios acendendo em volta e o centro respirando.
 * Aparece com um pequeno atraso, para não piscar quando os dados chegam rápido.
 */
export function LoadingScreen({ label = 'Carregando seus dados', error = false }: { label?: string; error?: boolean }) {
  return (
    <main className="lf-loading grid min-h-svh place-items-center px-6">
      <div className="flex flex-col items-center gap-8">
        {error ? null : (
          <svg viewBox="-100 -100 200 200" className="size-28" aria-hidden>
            <defs>
              <radialGradient id="lf-loading-glow">
                <stop offset="0" stopColor="var(--lf-signal)" stopOpacity="0.9" />
                <stop offset="1" stopColor="var(--lf-signal)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <g stroke="var(--lf-signal)" strokeLinecap="round">
              {RAYS.map((deg, i) => {
                const major = i % 4 === 0
                const mid = i % 2 === 0
                return (
                  <line
                    key={deg}
                    className="lf-loading-ray"
                    x1="0"
                    y1={major ? -26 : -24}
                    x2="0"
                    y2={major ? -84 : mid ? -66 : -50}
                    strokeWidth={major ? 3 : mid ? 2 : 1.4}
                    transform={`rotate(${deg})`}
                    style={{ animationDelay: `${(i * 1.6) / RAYS.length}s` }}
                  />
                )
              })}
            </g>
            <circle r="44" fill="url(#lf-loading-glow)" className="lf-loading-core" />
            <circle r="12" fill="var(--lf-text)" />
          </svg>
        )}
        <p className="hud text-center whitespace-normal" role="status" aria-live="polite">
          {label}
          {error ? null : (
            <span aria-hidden className="lf-loading-dots">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          )}
        </p>
      </div>
    </main>
  )
}

import { memo, type CSSProperties } from 'react'
import { type BackgroundConfig, type Stage, type StageLayout } from '@/config/background'
import { stageOf } from '@/config/themes'
import { useTheme } from '@/hooks/use-theme'
import { useReducedMotion } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

/**
 * Fundo do app: a imagem de referência girando no plano do disco
 * (desinclina → gira → reinclina, só CSS). Nas abas ela fica escurecida e desfocada.
 */
export const BlackHole = memo(function BlackHole({
  layout,
  dim,
  scrolls = false,
}: {
  layout: StageLayout
  dim: boolean
  /** Celular, no Início: o fundo rola junto com a página em vez de ficar parado. */
  scrolls?: boolean
}) {
  const theme = useTheme()
  const stage = stageOf(theme, layout)
  const reduced = useReducedMotion()
  const bg = theme.background
  const mask = `radial-gradient(ellipse ${stage.maskW * 100}vw ${stage.maskH * 100}vh at ${stage.cx * 100}% ${stage.cy * 100}%, #000 45%, transparent 100%)`

  const wrapper: CSSProperties = {
    WebkitMaskImage: bg.kind === 'image' ? mask : undefined,
    maskImage: bg.kind === 'image' ? mask : undefined,
    filter: dim ? 'var(--lf-bg-filter) brightness(var(--lf-bg-dim)) blur(var(--lf-bg-blur))' : 'var(--lf-bg-filter)',
    transform: dim ? 'scale(1.04)' : 'none',
    transition: 'filter var(--lf-dur-bg) var(--lf-ease), transform var(--lf-dur-bg) var(--lf-ease)',
  }

  return (
    <div aria-hidden className={cn('pointer-events-none z-0 overflow-hidden', scrolls ? 'absolute inset-x-0 top-0 h-svh' : 'fixed inset-0')} style={wrapper}>
      {bg.kind === 'image' ? (
        <SpinningImage key={bg.src} layout={layout} stage={stage} bg={bg} />
      ) : bg.kind === 'still' ? (
        <StillImage key={bg.src} layout={layout} stage={stage} bg={bg} />
      ) : bg.kind === 'aurora' ? (
        <Aurora />
      ) : (
        <video className="absolute inset-0 size-full object-cover" src={bg.src} poster={bg.poster} autoPlay={!reduced} muted loop playsInline />
      )}
      {/* Quando rola com a página, a imagem se dissolve no fundo em vez de terminar numa linha */}
      {scrolls ? <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-b from-transparent to-(--lf-bg)" /> : null}
    </div>
  )
})

/** Manchas de cor grandes e suaves que flutuam devagar (só transform, sem filtro de desfoque). */
function Aurora() {
  return (
    <div className="lf-aurora absolute inset-0">
      <span className="lf-aurora-blob lf-aurora-a" />
      <span className="lf-aurora-blob lf-aurora-b" />
      <span className="lf-aurora-blob lf-aurora-c" />
      <span className="lf-aurora-blob lf-aurora-d" />
    </div>
  )
}

function SpinningImage({ layout, stage, bg }: { layout: StageLayout; stage: Stage; bg: BackgroundConfig }) {
  if (bg.kind !== 'image') return null
  const { src, width, height, hx, hy, tilt, squash, scale } = bg
  const w = scale[layout] * 100 // em vw
  const h = (w * height) / width

  return (
    <div
      className="absolute size-0"
      style={{
        left: `${stage.cx * 100}%`,
        top: `${stage.cy * 100}%`,
        transform: `rotate(${tilt}deg) scaleY(${squash})`,
      }}
    >
      <div className="lf-spin absolute size-0">
        <div className="absolute size-0" style={{ transform: `scaleY(${1 / squash}) rotate(${-tilt}deg)` }}>
          <img
            src={src}
            alt=""
            decoding="async"
            fetchPriority="high"
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ width: `${w}vw`, height: `${h}vw`, left: `${-hx * w}vw`, top: `${-hy * h}vw` }}
          />
        </div>
      </div>
    </div>
  )
}

/** Imagem parada cobrindo a tela, com o ponto focal sobre a origem dos raios e uma respiração lenta. */
function StillImage({ layout, stage, bg }: { layout: StageLayout; stage: Stage; bg: BackgroundConfig }) {
  if (bg.kind !== 'still') return null
  const { src, width, height, fx, fy, cover, frame, spin } = bg
  const spinMask = `radial-gradient(circle closest-side at ${fx * 100}% ${fy * 100}%, #000 62%, transparent 96%)`
  const k = cover[layout]
  const fh = frame?.[layout]
  // Quadro: altura fixa e laterais fundidas. Senão, largura que cobre a tela nos dois sentidos.
  const w = fh ? `${((fh * 100 * width) / height).toFixed(2)}vh` : `max(${k * 100}vw, ${((k * 100 * width) / height).toFixed(2)}vh)`
  // só as bordas se fundem no fundo; o miolo da gravura fica inteiro
  // (no celular o quadro é mais largo que a tela, então quem se funde são as bordas de cima e de baixo)
  const fade = fh
    ? layout === 'mobile'
      ? 'linear-gradient(180deg, transparent, #000 12%, #000 78%, transparent)'
      : 'linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent)'
    : undefined
  const size: CSSProperties = { width: w, aspectRatio: `${width} / ${height}` }
  return (
    <>
      <div className="absolute" style={{ left: `${stage.cx * 100}%`, top: `${stage.cy * 100}%` }}>
        {/* O quadro respira; a foto parada cobre a tela e, se o tema pedir, uma cópia do miolo gira em volta do centro. */}
        <div
          className="lf-breathe absolute"
          style={{
            ...size,
            transform: `translate(${-fx * 100}%, ${-fy * 100}%)`,
            transformOrigin: `${fx * 100}% ${fy * 100}%`,
            WebkitMaskImage: fade,
            maskImage: fade,
          }}
        >
          <img src={src} alt="" decoding="async" fetchPriority="high" draggable={false} className="absolute inset-0 size-full max-w-none select-none" />
          {spin ? (
            <div className="lf-spin absolute size-0" style={{ left: `${fx * 100}%`, top: `${fy * 100}%` }}>
              <img
                src={src}
                alt=""
                decoding="async"
                draggable={false}
                className="absolute max-w-none select-none"
                style={{
                  ...size,
                  transform: `translate(${-fx * 100}%, ${-fy * 100}%)`,
                  // só o círculo em volta do buraco gira; a borda se dissolve na foto parada
                  WebkitMaskImage: spinMask,
                  maskImage: spinMask,
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
      {/* Vinheta: escurece as bordas para o texto do HUD ler bem */}
      <div className="absolute inset-0" style={{ background: 'var(--lf-vignette)' }} />
    </>
  )
}

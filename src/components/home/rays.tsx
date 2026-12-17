import { useEffect, useRef, type KeyboardEvent } from 'react'
import { type StageLayout } from '@/config/background'
import { stageOf } from '@/config/themes'
import { useTheme } from '@/hooks/use-theme'

/**
 * Raios desenhados em canvas saindo do buraco negro; cada raio é uma aba.
 * Funciona como um seletor giratório ("ponteiro de relógio"):
 * arrastar (toque ou mouse) ou roda do mouse gira; tocar/clicar num raio abre a aba.
 * Estado de animação vive em refs para não re-renderizar a cada quadro.
 */
interface RaysProps {
  layout: StageLayout
  labels: readonly string[]
  selected: number
  /** Raio sendo aberto (brilha e se estende até a borda). */
  launching: number | null
  /** Raio que volta da aba (começa estendido e se recolhe). */
  retractFrom: number | null
  onSelect: (index: number) => void
  onOpen: (index: number) => void
}

const GEOMETRY = {
  desktop: { base: 0, step: 0.36, r: 60, font: 12, dir: 'right' as const },
  mobile: { base: Math.PI / 2, step: 0.34, r: 34, font: 10, dir: 'down' as const },
}

function rayLength(layout: StageLayout, W: number, H: number, cx: number) {
  if (layout === 'desktop') return Math.max(220, Math.min(W * 0.33, W * (1 - cx) - 250))
  return Math.max(140, Math.min(H * 0.25, 230, W * 0.62))
}

interface Hit {
  i: number
  x0: number
  y0: number
  x1: number
  y1: number
  box: { x: number; y: number; w: number; h: number }
}

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3)
}

function distToSegment(px: number, py: number, h: Hit) {
  const dx = h.x1 - h.x0
  const dy = h.y1 - h.y0
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((px - h.x0) * dx + (py - h.y0) * dy) / len2))
  return Math.hypot(px - (h.x0 + t * dx), py - (h.y0 + t * dy))
}

export function Rays({ layout, labels, selected, launching, retractFrom, onSelect, onOpen }: RaysProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const geo = GEOMETRY[layout]
  const count = labels.length

  // valores transitórios (não causam render)
  const rotRef = useRef(-selected * geo.step)
  const targetRef = useRef(-selected * geo.step)
  const activeRef = useRef(selected)
  const hitsRef = useRef<Hit[]>([])
  const extRef = useRef({ from: retractFrom !== null ? 1 : 0, to: 0, start: 0, index: retractFrom ?? selected })
  const propsRef = useRef({ labels, onSelect, onOpen })
  // As cores do canvas vêm do CSS: redesenha quando o tema muda.
  const theme = useTheme()
  const themeId = theme.id

  useEffect(() => {
    propsRef.current = { labels, onSelect, onOpen }
  })

  const clampTarget = (t: number) => Math.max(-(count - 1) * geo.step, Math.min(0, t))
  const indexOf = (t: number) => Math.min(count - 1, Math.max(0, Math.round(-t / geo.step)))

  // seleção vinda de fora (teclado, leitor de tela)
  useEffect(() => {
    if (indexOf(targetRef.current) !== selected) targetRef.current = -selected * geo.step
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  // início da extensão do raio ao abrir uma aba
  useEffect(() => {
    if (launching === null) return
    extRef.current = { from: 0, to: 1, start: performance.now(), index: launching }
    targetRef.current = -launching * geo.step
  }, [launching, geo.step])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const stage = stageOf(theme, layout)
    const colors = {
      ray: [cssVar('--lf-ray-1'), cssVar('--lf-ray-2'), cssVar('--lf-ray-3'), cssVar('--lf-ray-4')],
      fire: cssVar('--lf-signal-rgb'),
      hot: cssVar('--lf-signal'),
      muted: cssVar('--lf-muted'),
      labelOn: cssVar('--lf-ray-label-on') || cssVar('--lf-signal'),
      labelOff: cssVar('--lf-ray-label-off') || cssVar('--lf-muted'),
      labelGlow: cssVar('--lf-ray-label-glow'),
      labelBg: cssVar('--lf-ray-label-bg'),
      halo: cssVar('--lf-ray-halo'),
      mono: cssVar('--lf-font-mono'),
      launchMs: parseFloat(cssVar('--lf-dur-launch')) || 0,
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const stars = Array.from({ length: layout === 'desktop' ? 120 : 60 }, () => ({
      x: Math.random(),
      y: Math.random(),
      a: Math.random() * 0.5,
    }))

    let W = 0
    let H = 0
    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      W = canvas.clientWidth
      H = canvas.clientHeight
      canvas.width = W * dpr
      canvas.height = H * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    let raf = 0
    const frame = (now: number) => {
      const { labels } = propsRef.current
      rotRef.current = reduced ? targetRef.current : rotRef.current + (targetRef.current - rotRef.current) * 0.14

      const e = extRef.current
      if (e.start === 0) e.start = now
      const p = colors.launchMs > 0 ? Math.min(1, (now - e.start) / colors.launchMs) : 1
      const ext = e.from + (e.to - e.from) * easeOutCubic(p)

      const act = indexOf(targetRef.current)
      if (act !== activeRef.current) {
        activeRef.current = act
        propsRef.current.onSelect(act)
      }

      ctx.clearRect(0, 0, W, H)
      for (const s of stars) {
        ctx.fillStyle = `rgba(255,255,255,${s.a * 0.35})`
        ctx.fillRect(s.x * W, s.y * H, 1, 1)
      }

      const X = W * stage.cx
      const Y = H * stage.cy
      const len = rayLength(layout, W, H, stage.cx)
      const hits: Hit[] = []

      labels.forEach((label, i) => {
        const ang = geo.base + i * geo.step + rotRef.current
        const dist = Math.abs(i * geo.step + rotRef.current)
        const isExt = i === e.index && ext > 0
        let vis = Math.max(0, 1 - dist / (geo.step * 3))
        if (!isExt) vis *= 1 - ext
        if (vis <= 0.01 && !isExt) return
        if (isExt) vis = Math.max(vis, 1)
        const isA = i === act
        const cos = Math.cos(ang)
        const sin = Math.sin(ang)

        // até a borda da tela ao abrir
        const toEdgeX = cos > 0 ? (W - X) / cos : cos < 0 ? -X / cos : Infinity
        const toEdgeY = sin > 0 ? (H - Y) / sin : sin < 0 ? -Y / sin : Infinity
        const edge = Math.min(toEdgeX, toEdgeY)
        const l = isExt ? len + (edge - len) * ext : len

        const x0 = X + cos * geo.r
        const y0 = Y + sin * geo.r
        const x1 = X + cos * l
        const y1 = Y + sin * l
        const g = ctx.createLinearGradient(x0, y0, x1, y1)
        g.addColorStop(0, colors.ray[0])
        g.addColorStop(0.35, colors.ray[1])
        g.addColorStop(0.7, colors.ray[2])
        g.addColorStop(1, colors.ray[3])

        ctx.save()
        // com halo (Paraíso): raio escuro com um contorno de luz, legível sobre a gravura e sobre o fundo escuro
        ctx.globalAlpha = (isA || isExt ? 0.95 : colors.halo ? 0.7 : 0.35) * vis
        ctx.strokeStyle = g
        ctx.lineWidth = isA || isExt ? 2 + ext : colors.halo ? 1.4 : 1
        if (isA || isExt) {
          ctx.shadowColor = `rgba(${colors.fire},0.95)`
          ctx.shadowBlur = 14 + 22 * ext
        } else if (colors.halo) {
          ctx.shadowColor = colors.halo
          ctx.shadowBlur = 6
        }
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
        ctx.restore()

        // nó e rótulo
        const labelFade = isExt ? 1 - ext : 1
        const lx = X + cos * (len + 10)
        const ly = Y + sin * (len + 10)
        ctx.save()
        ctx.globalAlpha = vis * labelFade
        ctx.fillStyle = `rgb(${colors.fire})`
        ctx.beginPath()
        ctx.arc(lx, ly, isA ? 5 : 3, 0, Math.PI * 2)
        ctx.fill()
        if (isA) {
          ctx.strokeStyle = `rgba(${colors.fire},0.55)`
          ctx.beginPath()
          ctx.arc(lx, ly, 10, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.font = `${isA ? 500 : 400} ${geo.font}px ${colors.mono}`
        ctx.fillStyle = isA ? colors.labelOn : colors.labelOff
        if (colors.labelGlow) {
          ctx.shadowColor = colors.labelGlow
          ctx.shadowBlur = 10
        }
        if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0.12em'
        const text = (isA ? '| ' : '') + label.toUpperCase() + (isA ? ' |' : '')
        const tw = ctx.measureText(text).width
        // fundo claro só atrás do nome selecionado (Paraíso)
        if (colors.labelBg && isA) {
          const fill = ctx.fillStyle
          ctx.shadowBlur = 0
          ctx.fillStyle = colors.labelBg
          ctx.beginPath()
          if (geo.dir === 'right') ctx.roundRect(lx + 9, ly - geo.font / 2 - 6, tw + 12, geo.font + 12, 4)
          else ctx.roundRect(lx - tw / 2 - 7, ly + 9, tw + 12, geo.font + 11, 4)
          ctx.fill()
          ctx.fillStyle = fill
          if (colors.labelGlow) ctx.shadowBlur = 10
        }
        let box: Hit['box']
        if (geo.dir === 'right') {
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(text, lx + 16, ly)
          if (!isA && colors.labelGlow) ctx.fillText(text, lx + 16, ly) // halo mais forte
          box = { x: lx - 12, y: ly - 14, w: tw + 32, h: 28 }
        } else {
          ctx.textAlign = 'center'
          ctx.textBaseline = 'top'
          ctx.fillText(text, lx, ly + 14)
          if (!isA && colors.labelGlow) ctx.fillText(text, lx, ly + 14) // halo mais forte
          box = { x: lx - tw / 2 - 8, y: ly - 12, w: tw + 16, h: 40 }
        }
        ctx.restore()
        if (vis > 0.15) hits.push({ i, x0, y0, x1: lx, y1: ly, box })
      })

      // arco-guia do seletor
      ctx.save()
      ctx.globalAlpha = 1 - ext
      ctx.strokeStyle = 'rgba(255,255,255,.06)'
      ctx.setLineDash([2, 6])
      ctx.beginPath()
      ctx.arc(X, Y, len + 10, geo.base - geo.step * 2.2, geo.base + geo.step * 2.2)
      ctx.stroke()
      ctx.restore()

      hitsRef.current = hits
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, themeId])

  // ponteiro: arrastar gira; toque curto num raio abre
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let drag: { x: number; y: number; t: number; moved: boolean; id: number } | null = null
    let wheelAcc = 0
    let wheelLock = 0

    const hitAt = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      let best: Hit | null = null
      let bestD = Infinity
      for (const h of hitsRef.current) {
        const inBox = px >= h.box.x && px <= h.box.x + h.box.w && py >= h.box.y && py <= h.box.y + h.box.h
        const d = inBox ? 0 : distToSegment(px, py, h)
        if (d < 16 && d < bestD) {
          best = h
          bestD = d
        }
      }
      return best
    }

    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, t: targetRef.current, moved: false, id: e.pointerId }
    }
    const move = (e: PointerEvent) => {
      if (!drag) {
        canvas.style.cursor = hitAt(e) ? 'pointer' : 'grab'
        return
      }
      const d = geo.dir === 'right' ? e.clientY - drag.y : drag.x - e.clientX
      if (!drag.moved && Math.abs(d) > 6) {
        drag.moved = true
        canvas.setPointerCapture(drag.id)
        canvas.style.cursor = 'grabbing'
      }
      if (drag.moved) targetRef.current = clampTarget(drag.t - d * 0.006)
    }
    const up = (e: PointerEvent) => {
      if (!drag) return
      // Cancelado pelo navegador (ex.: virou rolagem da página): não é um toque num raio.
      if (e.type === 'pointercancel' && !drag.moved) {
        drag = null
        canvas.style.cursor = 'grab'
        return
      }
      if (drag.moved) {
        targetRef.current = clampTarget(Math.round(targetRef.current / geo.step) * geo.step)
      } else {
        const hit = hitAt(e)
        if (hit) propsRef.current.onOpen(hit.i)
      }
      drag = null
      canvas.style.cursor = 'grab'
    }
    const wheel = (e: WheelEvent) => {
      // No layout de celular a rodinha rola a página; só o gesto lateral (trackpad ou Shift) gira.
      const delta = geo.dir === 'down' ? (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0) : e.deltaY
      if (delta === 0) return
      e.preventDefault()
      const now = performance.now()
      wheelAcc += delta
      if (now < wheelLock || Math.abs(wheelAcc) < 30) return
      const dir = Math.sign(wheelAcc)
      wheelAcc = 0
      wheelLock = now + 160
      targetRef.current = clampTarget(Math.round(targetRef.current / geo.step) * geo.step - dir * geo.step)
    }

    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('wheel', wheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, count])

  const onKeyDown = (e: KeyboardEvent) => {
    const next = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    if (next !== undefined) {
      e.preventDefault()
      targetRef.current = clampTarget(targetRef.current - next * geo.step)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onOpen(activeRef.current)
    }
  }

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      role="slider"
      aria-label="Seletor de abas: use as setas para girar e Enter para abrir"
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={selected + 1}
      aria-valuetext={labels[selected]}
      onKeyDown={onKeyDown}
      className={`peer absolute inset-0 size-full outline-none ${layout === 'mobile' ? 'touch-pan-y' : 'touch-none'}`}
      style={{ cursor: 'grab' }}
    />
  )
}

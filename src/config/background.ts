/**
 * Mídia de fundo (o buraco negro). Troque `kind` para 'video' e informe `src`
 * para usar um vídeo no lugar da imagem girando.
 *
 * Geometria da imagem de referência: (hx, hy) é o centro do buraco em fração da imagem,
 * `tilt` é a inclinação do disco em graus e `squash` o achatamento da elipse.
 * O giro desfaz a inclinação, gira no plano do disco e reinclina.
 */
export type BackgroundConfig =
  | {
      kind: 'image'
      src: string
      width: number
      height: number
      hx: number
      hy: number
      tilt: number
      squash: number
      /** Largura da imagem em fração da largura da tela, por layout. */
      scale: { desktop: number; mobile: number }
    }
  | {
      /** Imagem parada (ex.: uma gravura), cobrindo a tela, com o ponto (fx, fy) da imagem sobre a origem dos raios. */
      kind: 'still'
      src: string
      width: number
      height: number
      fx: number
      fy: number
      /** Quanto a imagem passa da tela (1 = cobre exato), por layout. */
      cover: { desktop: number; mobile: number }
      /** Em vez de cobrir, mostra a imagem com esta altura (fração da tela) e funde as laterais no fundo. */
      frame?: Partial<Record<'desktop' | 'mobile', number>>
    }
  | { kind: 'video'; src: string; poster?: string }

/** Fundo do tema "Observatório" (preto e branco). Os outros temas ficam em config/themes.ts. */
export const BACKGROUND_OBSERVATORIO: BackgroundConfig = {
  kind: 'image',
  // Imagem anterior (fogo): '/media/buraco-negro.webp', 1900x1382, hx 0.582, hy 0.499, tilt -21, squash 0.55, scale 1.64/2.95
  src: '/media/buraco-negro-pb.png',
  width: 640,
  height: 360,
  hx: 0.492,
  hy: 0.54,
  tilt: 0,
  squash: 1,
  scale: { desktop: 1.15, mobile: 2.2 },
}

/** Posição e escala do buraco negro em cada layout (frações da tela). */
export const STAGE = {
  desktop: { cx: 0.5, cy: 0.5, maskW: 0.5, maskH: 0.48 },
  mobile: { cx: 0.5, cy: 0.24, maskW: 0.62, maskH: 0.26 },
} as const

export type StageLayout = keyof typeof STAGE
export type Stage = { cx: number; cy: number; maskW: number; maskH: number }

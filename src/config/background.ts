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
      /** Gira o círculo em volta de (fx, fy), como um disco, por cima da foto parada. */
      spin?: boolean
    }
  | { kind: 'video'; src: string; poster?: string }
  /** Manchas de cor suaves e desfocadas que se mexem devagar (tema Vidro); as cores vêm de --lf-aurora-*. */
  | { kind: 'aurora' }

/** Fundo do tema "Observatório" (preto e branco). Os outros temas ficam em config/themes.ts. */
export const BACKGROUND_OBSERVATORIO: BackgroundConfig = {
  // Foto cobrindo a tela; (fx, fy) é o centro do buraco, de onde saem os raios. O anel em volta gira.
  kind: 'still',
  spin: true,
  src: '/media/buraco-negro-pb.png',
  width: 1344,
  height: 756,
  fx: 0.5,
  fy: 0.496,
  cover: { desktop: 1.05, mobile: 1 },
  // No celular (tela em pé) a foto deitada aparece inteira no alto, com as bordas de cima e de baixo se dissolvendo.
  frame: { mobile: 0.62 },
}

/** Posição e escala do buraco negro em cada layout (frações da tela). */
export const STAGE = {
  desktop: { cx: 0.5, cy: 0.5, maskW: 0.5, maskH: 0.48 },
  mobile: { cx: 0.5, cy: 0.24, maskW: 0.62, maskH: 0.26 },
} as const

export type StageLayout = keyof typeof STAGE
export type Stage = { cx: number; cy: number; maskW: number; maskH: number }

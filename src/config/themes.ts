import { BACKGROUND_OBSERVATORIO, STAGE, type BackgroundConfig, type Stage, type StageLayout } from './background'

/**
 * Temas do app. Cada tema troca os tokens de styles/tokens.css (pelo atributo
 * <html data-theme="...">) e a mídia de fundo do buraco negro.
 * Para criar um tema: acrescente aqui e escreva o bloco [data-theme="id"] em tokens.css.
 */
export interface Theme {
  id: string
  name: string
  description: string
  background: BackgroundConfig
  /** Início: os raios saindo do fundo (padrão) ou o painel com saldo e lançamento rápido. */
  home?: 'rays' | 'panel'
  /** Onde nascem os raios neste tema (fração da tela), se diferente do padrão. */
  stage?: Partial<Record<StageLayout, Partial<Stage>>>
}

export const THEMES = [
  {
    id: 'paraiso',
    name: 'Paraíso',
    description: 'Gravura de Doré',
    // Gustave Doré, ilustração do Paraíso de Dante (domínio público).
    background: {
      kind: 'still',
      src: '/media/paraiso.webp',
      width: 1084,
      height: 1451,
      fx: 0.56,
      fy: 0.33,
      cover: { desktop: 1.1, mobile: 1.15 },
      // No computador a gravura é retrato: um quadro alto (1,5× a tela) para ocupar mais largura; o preto das laterais fica estreito.
      frame: { desktop: 1.5 },
    },
    // Os raios saem do brilho entre os anjos.
    stage: { desktop: { cx: 0.52, cy: 0.42 }, mobile: { cx: 0.55, cy: 0.27 } },
  },
  {
    id: 'observatorio',
    name: 'Observatório',
    description: 'Preto e branco',
    background: BACKGROUND_OBSERVATORIO,
  },
  {
    id: 'vidro',
    name: 'Vidro',
    description: 'Claro, vidro fosco',
    background: { kind: 'aurora' },
    /** Início próprio: saldo e lançamento rápido, sem o seletor de raios. */
    home: 'panel',
  },
] as const satisfies readonly Theme[]

export type ThemeId = (typeof THEMES)[number]['id']

export const DEFAULT_THEME: ThemeId = 'paraiso'

export function stageOf(theme: Theme, layout: StageLayout): Stage {
  return { ...STAGE[layout], ...theme.stage?.[layout] }
}

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

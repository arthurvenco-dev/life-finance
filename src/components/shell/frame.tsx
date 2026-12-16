import { TAB_COUNT, tabNumber, type TabConfig } from '@/config/tabs'
import { Hud } from './hud'
import { MonthSwitch, UserMenu } from './user-menu'

/**
 * HUD sem moldura (as linhas finas foram retiradas). No celular, o menu do usuário e o mês
 * ficam numa segunda faixa logo abaixo do topo; no computador, no rodapé (como no mockup).
 */
export function Frame({ tab, isDesktop }: { tab: TabConfig; isDesktop: boolean }) {
  const n = tabNumber(tab)
  return (
    <>
      {/* Celular: faixa escura atrás do topo, para o texto não se misturar com a imagem nem com o conteúdo rolando */}
      {isDesktop ? null : (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(var(--lf-frame-top)+2.75rem+28px)] bg-linear-to-b from-(--lf-bg) from-55% to-transparent"
        />
      )}
      <header className="fixed inset-x-0 top-0 z-30 flex h-(--lf-frame-top) items-center justify-between px-(--lf-gutter) pt-[env(safe-area-inset-top)]">
        <span className="brand text-xs lg:text-[15px]">
          life<span className="text-signal">·</span>finance
        </span>
        {isDesktop ? (
          <>
            <Hud className="absolute left-1/2 -translate-x-1/2">
              <b className="font-medium text-signal">
                {n} / {TAB_COUNT}
              </b>{' '}
              · {tab.name}
            </Hud>
            <UserMenu align="end" />
          </>
        ) : (
          <Hud className="text-[9.5px]">
            <b className="font-medium text-signal">
              {n}/{TAB_COUNT}
            </b>{' '}
            · {tab.name}
          </Hud>
        )}
      </header>

      {isDesktop ? (
        <footer className="fixed inset-x-0 bottom-0 z-30 flex h-(--lf-frame-bottom) items-center justify-end px-(--lf-gutter)">
          <MonthSwitch />
        </footer>
      ) : (
        <div className="fixed inset-x-(--lf-frame-x) top-(--lf-frame-top) z-30 flex h-11 items-center justify-between px-2 [--lf-hud-tracking:0.14em]">
          <UserMenu />
          <MonthSwitch compact />
        </div>
      )}
    </>
  )
}

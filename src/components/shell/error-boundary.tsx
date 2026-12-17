import { Component, type ReactNode } from 'react'

/**
 * Se alguma tela quebrar, mostra um aviso com botão de recarregar em vez de deixar a página em branco.
 * (Error boundaries ainda precisam ser componentes de classe no React.)
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('Erro na tela', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="grid min-h-svh place-items-center px-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <p className="hud whitespace-normal" role="alert">
            Algo deu errado nesta tela.
          </p>
          <button type="button" className="hud underline underline-offset-4" onClick={() => window.location.reload()}>
            Recarregar
          </button>
        </div>
      </main>
    )
  }
}

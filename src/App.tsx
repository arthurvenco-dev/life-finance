import { BrowserRouter } from 'react-router'
import { Login } from '@/components/shell/login'
import { Shell } from '@/components/shell/shell'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useDBStatus } from '@/data/store'
import { SessionProvider } from '@/hooks/session'
import { useSession } from '@/hooks/session-context'

function Loading({ label }: { label: string }) {
  return (
    <main className="grid min-h-svh place-items-center">
      <span className="hud" role="status">
        | {label} |
      </span>
    </main>
  )
}

function Gate() {
  const { ready, userId } = useSession()
  const status = useDBStatus()
  if (!ready) return <Loading label="Carregando" />
  if (!userId) return <Login />
  if (status === 'error') return <Loading label="Não foi possível carregar os dados. Recarregue a página" />
  if (status !== 'ready') return <Loading label="Carregando seus dados" />
  return <Shell />
}

export default function App() {
  return (
    <SessionProvider>
      <TooltipProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
        <Toaster position="top-center" />
      </TooltipProvider>
    </SessionProvider>
  )
}

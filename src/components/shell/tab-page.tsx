import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useNav } from './nav'

/** Estrutura comum das abas: área rolável dentro da moldura, título e ações. */
export function TabPage({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  const { back, phase } = useNav()
  return (
    <main
      data-leaving={phase === 'leaving' ? '' : undefined}
      className="lf-page relative z-10 mx-(--lf-frame-x) min-h-svh pt-[calc(var(--lf-frame-top)+2.75rem)] lg:fixed lg:inset-x-(--lf-frame-x) lg:top-(--lf-frame-top) lg:bottom-(--lf-frame-bottom) lg:mx-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pt-0"
    >
      <div className={cn('mx-auto flex w-full max-w-6xl flex-col gap-6 px-3 pt-4 pb-28 lg:px-8 lg:pt-8 lg:pb-12', className)}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3">
            <Button variant="ghost" size="sm" className="-ml-2 w-fit text-muted-foreground" onClick={back}>
              <ArrowLeft data-icon="inline-start" />
              Início
            </Button>
            <div className="flex flex-col gap-1">
              <h1 className="text-4xl leading-none lg:text-5xl">{title}</h1>
              {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
            </div>
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
        {children}
      </div>
    </main>
  )
}

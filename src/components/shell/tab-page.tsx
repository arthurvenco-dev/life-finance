import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Estrutura comum das páginas: título, ações e conteúdo. A página rola inteira. */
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
  return (
    <main className="lf-page relative z-10 min-h-svh pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pt-14 lg:pb-16">
      <div className={cn('mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-5 pb-8 lg:px-10 lg:pt-10 lg:pb-14', className)}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl leading-none lg:text-5xl">{title}</h1>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
        {children}
      </div>
    </main>
  )
}

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Rótulo de HUD entre barras: | 02 / 05 | */
export function Hud({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('hud', className)}>
      <span aria-hidden>| </span>
      {children}
      <span aria-hidden> |</span>
    </span>
  )
}

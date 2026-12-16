import type { ComponentProps } from 'react'
import { Input } from '@/components/ui/input'

/** Campo de valor em reais: aceita "1.234,56". */
export function MoneyInput(props: Omit<ComponentProps<typeof Input>, 'type' | 'inputMode'>) {
  return <Input type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" {...props} />
}

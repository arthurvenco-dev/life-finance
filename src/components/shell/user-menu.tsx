import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Landmark, LogOut } from 'lucide-react'
import { OpenFinanceDialog } from '@/components/open-finance/open-finance-dialog'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { THEMES, type Theme } from '@/config/themes'
import { useDB } from '@/data/store'
import { useMe } from '@/hooks/session-context'
import { setTheme, useTheme } from '@/hooks/use-theme'
import { mine, monthTransactions, recurringChecklist, summarize } from '@/lib/finance'
import { addMonths, currentMonth, formatBRL, monthLabel, monthShort } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Inicial do nome dentro de um anel com o brilho do tema. */
function Avatar({ name, size = 'sm' }: { name: string; size?: 'sm' | 'lg' }) {
  const initial = (name.trim()[0] ?? '?').toUpperCase()
  return (
    <span
      aria-hidden
      className={cn(
        'lf-avatar relative grid shrink-0 place-items-center rounded-full font-display leading-none text-signal',
        size === 'lg' ? 'size-16 text-4xl' : 'size-6 text-sm',
      )}
    >
      {initial}
    </span>
  )
}

/** Miniatura do tema: um recorte da imagem de fundo dele. */
function ThemeTile({ theme, active }: { theme: Theme; active: boolean }) {
  const bg = theme.background
  const src = bg.kind === 'video' ? bg.poster : bg.kind === 'aurora' ? undefined : bg.src
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => setTheme(theme.id)}
      data-theme-tile={theme.id}
      className={cn(
        'group/tile relative flex h-20 flex-1 flex-col justify-end overflow-hidden rounded-md p-2 text-left ring-1 transition-[box-shadow,transform] duration-150 ease-(--lf-ease-out) active:scale-[0.97]',
        active ? 'ring-2 ring-signal' : 'ring-glass-line hover:ring-signal/50',
      )}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className={cn(
            'absolute inset-0 size-full object-cover transition-transform duration-300 ease-(--lf-ease-out) group-hover/tile:scale-105',
            theme.id === 'observatorio' && 'grayscale',
          )}
        />
      ) : (
        <span aria-hidden className="lf-aurora-tile absolute inset-0 transition-transform duration-300 ease-(--lf-ease-out) group-hover/tile:scale-105" />
      )}
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/85 via-black/30 to-transparent" />
      <span className="relative text-[13px] font-medium text-white">{theme.name}</span>
      <span className="relative text-[10.5px] text-white/70">{theme.description}</span>
      {active ? (
        <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-signal text-primary-foreground">
          <Check className="size-3" />
        </span>
      ) : null}
    </button>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md bg-foreground/4 px-2.5 py-2 ring-1 ring-glass-line">
      <span className="hud truncate text-[9px] tracking-[0.16em]">{label}</span>
      <span className="figure truncate text-lg leading-tight">{value}</span>
    </div>
  )
}

/** | ARTHUR | — o nome abre o painel do perfil. */
export function UserMenu({ align = 'start', compact = false }: { align?: 'start' | 'end'; compact?: boolean }) {
  const { me, name, month, signOut } = useMe()
  const db = useDB()
  const label = name || 'Perfil'
  const [ofOpen, setOfOpen] = useState(false)
  const theme = useTheme()

  const summary = summarize(monthTransactions(mine(db.transactions, me), month))
  const checklist = recurringChecklist(db, month, me)
  const paid = checklist.filter((c) => c.paidBy).length
  const invested = mine(db.investments, me).reduce((s, i) => s + i.balance, 0)

  return (
    <div className="hud flex items-center gap-1">
      <Popover>
        <PopoverTrigger className="flex items-center gap-2 rounded-full py-0.5 pr-2 pl-0.5 uppercase transition-colors hover:text-foreground focus-visible:outline-none">
          <Avatar name={label} />
          <span className={compact ? 'sr-only' : undefined}>{label}</span>
        </PopoverTrigger>
        <PopoverContent align={align} sideOffset={10} className="lf-profile w-80 gap-4 overflow-hidden p-0">
          {/* Cabeçalho com o fundo do tema esmaecido */}
          <div className="relative flex items-center gap-4 px-4 pt-5 pb-3">
            <span aria-hidden className="lf-profile-glow pointer-events-none absolute inset-0" />
            <Avatar name={label} size="lg" />
            <div className="relative flex min-w-0 flex-col gap-1">
              <PopoverTitle className="truncate font-display text-3xl leading-none font-normal">{label}</PopoverTitle>
              <span className="hud text-[9.5px] tracking-[0.18em]">
                {monthLabel(month)} · {theme.name}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 px-4">
            <Stat label="Saldo mês" value={`${summary.balance < 0 ? '−' : ''}${formatBRL(Math.abs(summary.balance))}`} />
            <Stat label="Recorrentes" value={`${paid}/${checklist.length}`} />
            <Stat label="Investido" value={formatBRL(invested)} />
          </div>

          {THEMES.length > 1 ? (
            <div role="group" aria-label="Estilo" className="flex flex-col gap-2 px-4">
              <span className="hud text-[9.5px]">Estilo</span>
              <div className="flex gap-2">
                {THEMES.map((t) => (
                  <ThemeTile key={t.id} theme={t} active={theme.id === t.id} />
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-0.5 border-t border-border p-2">
            <Button variant="ghost" className="justify-start" onClick={() => setOfOpen(true)}>
              <Landmark data-icon="inline-start" />
              Open Finance
            </Button>
            <Button variant="ghost" className="justify-start text-muted-foreground" onClick={() => void signOut()}>
              <LogOut data-icon="inline-start" />
              Sair
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <OpenFinanceDialog open={ofOpen} onOpenChange={setOfOpen} />
    </div>
  )
}

/** | ‹ DEZEMBRO 2026 › | */
export function MonthSwitch({ compact = false }: { compact?: boolean }) {
  const { month, setMonth } = useMe()
  const isCurrent = month === currentMonth()
  return (
    <div className="hud flex items-center gap-1">
      <Button variant="ghost" size="icon-xs" aria-label="Mês anterior" onClick={() => setMonth(addMonths(month, -1))}>
        <ChevronLeft />
      </Button>
      <button
        type="button"
        className="rounded-sm uppercase hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:text-muted-foreground"
        disabled={isCurrent}
        onClick={() => setMonth(currentMonth())}
        title={isCurrent ? undefined : 'Voltar ao mês atual'}
      >
        {compact ? `${monthShort(month)} ${month.slice(0, 4)}` : monthLabel(month)}
      </button>
      <Button variant="ghost" size="icon-xs" aria-label="Próximo mês" disabled={isCurrent} onClick={() => setMonth(addMonths(month, 1))}>
        <ChevronRight />
      </Button>
    </div>
  )
}

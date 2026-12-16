import { useSyncExternalStore } from 'react'
import { DEFAULT_THEME, THEMES, themeById, type Theme } from '@/config/themes'

/** Tema escolhido, salvo neste aparelho e aplicado em <html data-theme>. */
const KEY = 'life-finance:theme'
const listeners = new Set<() => void>()

function read(): string {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && THEMES.some((t) => t.id === saved)) return saved
  } catch {
    /* sem localStorage */
  }
  return DEFAULT_THEME
}

let current = read()
document.documentElement.dataset.theme = current

export function setTheme(id: string) {
  current = themeById(id).id
  document.documentElement.dataset.theme = current
  try {
    localStorage.setItem(KEY, current)
  } catch {
    /* sem localStorage */
  }
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useTheme(): Theme {
  const id = useSyncExternalStore(subscribe, () => current)
  return themeById(id)
}

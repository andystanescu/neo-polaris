import { useSyncExternalStore } from 'react'

type Theme = 'light' | 'dark'
export type Appearance = Theme | 'system'

const storageKey = 'polaris.theme'
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function parseTheme(value: string | null): Theme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined
}

function readPreference() {
  try { return parseTheme(localStorage.getItem(storageKey)) } catch { return undefined }
}

let preference = readPreference()

function getPreviewTheme() {
  return parseTheme(new URLSearchParams(window.location.search).get('theme'))
}

function getAppearance(): Appearance {
  return getPreviewTheme() ?? preference ?? 'system'
}

function applyTheme() {
  const appearance = getAppearance()
  document.documentElement.dataset.theme = appearance === 'system'
    ? systemTheme.matches ? 'dark' : 'light'
    : appearance
  listeners.forEach(notify => notify())
}

export function initializeTheme() {
  applyTheme()
  systemTheme.addEventListener('change', applyTheme)
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== null) return
    preference = readPreference()
    applyTheme()
  })
  window.addEventListener('popstate', applyTheme)
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export function useAppearance() {
  return useSyncExternalStore(subscribe, getAppearance)
}

function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme)
}

export function setAppearance(appearance: Appearance) {
  preference = appearance === 'system' ? undefined : appearance
  try {
    if (preference) localStorage.setItem(storageKey, preference)
    else localStorage.removeItem(storageKey)
  } catch { /* Keep the choice for this session. */ }

  if (getPreviewTheme()) {
    const url = new URL(window.location.href)
    if (preference) url.searchParams.set('theme', preference)
    else url.searchParams.delete('theme')
    window.history.replaceState(window.history.state, '', url)
  }
  applyTheme()
}

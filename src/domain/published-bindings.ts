import { foundationTokenLabel } from './catalogue.ts'
import type { Foundations, PropertyValue } from './foundations.ts'

export function publishedBinding<K extends Exclude<PropertyValue['kind'], 'text'>>(foundations: Foundations, kind: K, paths: readonly string[]) {
  const available = Object.keys(foundations[kind] ?? {})
  for (const path of paths) {
    const matches = available.filter(id => foundationTokenLabel(kind, id).replace(/[./]/g, '/').toLowerCase() === path)
    if (matches.length === 1) return { kind, token: matches[0] } as Extract<PropertyValue, { kind: K }>
  }
}

export function textBinding(value: string): PropertyValue { return { kind: 'text', value } }

export function publishedDimension<K extends 'radii' | 'spacing' | 'sizes'>(foundations: Foundations, kind: K, paths: readonly string[], px: number) {
  const named = publishedBinding(foundations, kind, paths)
  if (named) return named
  const matches = Object.entries(foundations[kind] ?? {}).filter(([, value]) => value === px)
  return matches.length === 1 ? { kind, token: matches[0]![0] } as Extract<PropertyValue, { kind: K }> : textBinding(`${px}px`)
}

import { listFoundationOptions } from '../domain/foundations.ts'
import type { FoundationKind } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { foundationAreas } from '../domain/workspace-import.ts'

export const searchGroups = ['Components', 'Tokens', 'Icons', 'Patterns', 'Layouts'] as const
export type SearchGroup = typeof searchGroups[number]
export type SearchEntry = {
  id: string
  label: string
  group: SearchGroup
  area: 'components' | 'foundations' | 'library'
  detail: string
  swatch?: string
}

export function indexWorkspace(project: Project): SearchEntry[] {
  const groups = { component: 'Components', pattern: 'Patterns', layout: 'Layouts' } as const
  const entities = Object.values(project.entities).flatMap((entity): SearchEntry[] => entity ? [{
    id: entity.id, label: entity.name, group: groups[entity.kind], detail: groups[entity.kind],
    area: entity.kind === 'component' ? 'components' : 'library',
  }] : [])
  const kinds = Object.keys(foundationAreas) as FoundationKind[]
  const tokens = kinds.flatMap(kind => listFoundationOptions(project.foundations, kind).map(({ token, value }): SearchEntry => ({
    id: token, label: token, group: 'Tokens', area: 'foundations',
    detail: typeof value === 'number' ? `${value}px` : value ?? '',
    ...(kind === 'colours' && typeof value === 'string' ? { swatch: value } : {}),
  })))
  return [...entities, ...tokens]
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[./_-]+/g, ' ')
}

export function parseSearch(input: string) {
  const words = input.trim()
  const scope = /^(component|token|icon|pattern|layout)s?:\s*/i.exec(words)
  const groups: Record<string, SearchGroup> = { component: 'Components', token: 'Tokens', icon: 'Icons', pattern: 'Patterns', layout: 'Layouts' }
  return { term: words.slice(scope?.[0].length ?? 0).trim(), group: groups[scope?.[1]?.toLowerCase() ?? ''] }
}

export function findSearchEntries(entries: SearchEntry[], input: string) {
  const { term, group } = parseSearch(input)
  const needle = normalize(term)
  return entries.flatMap(entry => {
    if (group && entry.group !== group) return []
    const label = normalize(entry.label)
    const match = label.indexOf(needle)
    const rank = match === 0 ? 0 : match > 0 ? label[match - 1] === ' ' ? 1 : 2
      : normalize(entry.detail).includes(needle) ? 3 : -1
    return rank < 0 ? [] : [{ entry, rank }]
  }).sort((a, b) => a.rank - b.rank || a.entry.label.localeCompare(b.entry.label)).map(match => match.entry)
}

function editDistance(left: string, right: string) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 0; i < left.length; i++) {
    const next = [i + 1]
    for (let j = 0; j < right.length; j++) {
      next.push(Math.min(next[j]! + 1, previous[j + 1]! + 1, previous[j]! + Number(left[i] !== right[j])))
    }
    previous = next
  }
  return previous[right.length]!
}

export function suggestSearchEntries(entries: SearchEntry[], input: string) {
  const { group, term } = parseSearch(input)
  const query = normalize(term)
  if (query.length < 3 || query.length > 48) return []
  const limit = Math.min(3, Math.floor(query.length / 3))
  return entries.filter(entry => !group || entry.group === group).map(entry => {
    const label = normalize(entry.label)
    const parts = [label, ...label.split(/\s+/)].filter(part => Math.abs(part.length - query.length) <= limit)
    return { entry, distance: Math.min(...parts.map(part => editDistance(query, part))) }
  }).filter(result => result.distance <= limit).sort((a, b) => a.distance - b.distance).slice(0, 3).map(result => result.entry)
}

import type { Foundations } from './foundations.ts'

export const categoryNames = {
  colours: 'Colours', typography: 'Typography', spacing: 'Spacing', sizes: 'Sizes',
  radii: 'Radii', elevation: 'Elevation', breakpoints: 'Breakpoints', icons: 'Icons',
} satisfies Record<keyof Foundations, string>
export type Category = keyof typeof categoryNames
export const categories = Object.keys(categoryNames) as Category[]
export const entityAreas = { component: 'components', pattern: 'patterns', layout: 'layouts' } as const

export const foundationTokenPrefixes = {
  colours: 'colour', typography: 'typography', spacing: 'spacing', sizes: 'size',
  radii: 'radius', elevation: 'elevation', breakpoints: 'breakpoint', icons: 'icons',
} satisfies Record<Category, string>

const foundationNamespaces = new Map<string, Category>([
  ['colour', 'colours'], ['color', 'colours'], ['colours', 'colours'], ['colors', 'colours'],
  ['radius', 'radii'], ['radii', 'radii'], ['spacing', 'spacing'], ['size', 'sizes'], ['sizes', 'sizes'],
  ['breakpoint', 'breakpoints'], ['breakpoints', 'breakpoints'], ['typography', 'typography'],
  ['elevation', 'elevation'], ['shadow', 'elevation'], ['shadows', 'elevation'],
  ['icon', 'icons'], ['icons', 'icons'],
])

export function foundationTokenNamespace(token: string) {
  const segments = token.split(/[./]/)
  const kind = segments.length > 1 ? foundationNamespaces.get(segments[0]!.toLowerCase()) : undefined
  return { kind, segments: kind ? segments.slice(1) : segments }
}

export function foundationTokenLabel(kind: Category, token: string) {
  const namespace = foundationTokenNamespace(token)
  if (namespace.kind !== kind) return token.replaceAll('.', '/')
  const path = namespace.segments.join('/')
  // Older imports could prepend the canonical namespace to one of its aliases.
  const legacy = foundationTokenNamespace(path)
  return legacy.kind === kind && namespace.segments[0] !== foundationTokenPrefixes[kind] ? legacy.segments.join('/') : path
}

export function foundationTokenGroup(kind: Category, token: string) {
  const path = foundationTokenLabel(kind, token)
  const separator = path.indexOf('/')
  return separator > 0 ? path.slice(0, separator) : undefined
}

export function foundationGroupLabel(group: string) {
  return group.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase())
}

export function groupFoundationTokens(kind: Category, tokens: readonly string[]) {
  const groups = new Map<string, { label: string; tokens: string[] }>()
  for (const token of tokens) {
    const prefix = foundationTokenGroup(kind, token)
    const id = prefix?.toLowerCase() ?? ''
    const group = groups.get(id) ?? { label: prefix ? foundationGroupLabel(prefix) : 'Other', tokens: [] }
    group.tokens.push(token)
    groups.set(id, group)
  }
  const other = groups.get('')
  groups.delete('')
  const result = [...groups].map(([id, group]) => ({ id, ...group }))
  if (other) result.push({ id: '', ...other })
  return result
}


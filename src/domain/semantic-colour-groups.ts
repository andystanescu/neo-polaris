import { contrastRatio, displayPalette, resolveSemanticColours, type Colours, type SemanticBindings } from './colours.ts'
import type { ColourToken } from './foundations.ts'
import type { Project } from './project.ts'

export type SemanticGroupNames = Readonly<Partial<Record<string, string>>>

export function semanticPrefix(token: ColourToken) {
  const [prefix, ...rest] = token.slice('colour.'.length).split(/[./]/)
  return rest.length ? prefix?.toLowerCase() ?? '' : ''
}

export function tokenCount(count: number) {
  return `${count} ${count === 1 ? 'token' : 'tokens'}`
}

const groupLabels = new Map([['bg', 'Background'], ['text', 'Text'], ['border', 'Border'], ['icon', 'Icon']])
const checkedBorders = new Set(['control', 'focus', 'strong', 'brand', 'danger'])

export function semanticColourGroups(semantic: ReadonlyMap<ColourToken, string>, colours: Colours,
  bindings: SemanticBindings, names: SemanticGroupNames, project: Project) {
  const groups = new Map<string, ColourToken[]>()
  for (const token of semantic.keys()) {
    const prefix = semanticPrefix(token)
    const tokens = groups.get(prefix) ?? []
    tokens.push(token)
    groups.set(prefix, tokens)
  }
  const orderedPrefixes = new Set([...groupLabels.keys()].filter(prefix => groups.has(prefix) || Object.hasOwn(names, prefix)))
  for (const prefix of Object.keys(names)) orderedPrefixes.add(prefix)
  for (const prefix of groups.keys()) orderedPrefixes.add(prefix)

  const components = new Set<ColourToken>()
  const patternsAndLayouts = new Set<ColourToken>()
  for (const version of Object.values(project.versions)) {
    if (!version) continue
    const usage = version.kind === 'component' ? components : patternsAndLayouts
    for (const property of Object.values(version.properties)) {
      if (property.kind === 'colours') usage.add(property.token)
    }
  }

  const light = resolveSemanticColours(colours, bindings)
  const dark = resolveSemanticColours(colours, bindings, 'dark')
  const paths = new Map([...semantic.keys()].map(token => [token.slice('colour.'.length).replaceAll('/', '.'), token]))
  const needsAttention = new Set<ColourToken>()
  let unmapped = 0
  for (const token of semantic.keys()) {
    const mapping = bindings[token]
    if ((mapping?.light && !colours[mapping.light]) || (mapping?.dark && !colours[mapping.dark])) {
      unmapped++
      needsAttention.add(token)
      continue
    }
    const prefix = semanticPrefix(token)
    const name = token.slice('colour.'.length + prefix.length + 1)
    const threshold = prefix === 'text' ? 4.5 : prefix === 'icon' || (prefix === 'border' && checkedBorders.has(name)) ? 3 : 0
    if (!threshold || name === 'disabled') continue
    const paired = name === 'on-brand' ? 'brand' : name === 'on-danger' ? 'danger'
      : name === 'nav' || name === 'nav-active' ? 'nav' : name === 'inverse' ? 'inverse'
      : name === 'brand-pressed' ? 'brand-subtle' : 'surface'
    const backgrounds = [paired, 'subtle', 'canvas'].map(background => paths.get(`bg.${background}`))
    if (backgrounds.some(background => background && [light, dark].some(mode => {
      const foreground = mode[token], backdrop = mode[background]
      return foreground && backdrop && (contrastRatio(foreground, backdrop) ?? Infinity) < threshold
    }))) needsAttention.add(token)
  }

  const unused = [...semantic.keys()].filter(token => !components.has(token))
  const patternsOnly = unused.filter(token => patternsAndLayouts.has(token)).length
  return {
    groups: [...orderedPrefixes].map(prefix => {
      const tokens = groups.get(prefix) ?? []
      const name = (Object.hasOwn(names, prefix) ? names[prefix] : undefined) ?? groupLabels.get(prefix) ?? (displayPalette(prefix) || 'Other')
      return { prefix, name, tokens, review: tokens.filter(token => needsAttention.has(token)).length }
    }),
    needsAttention: [...needsAttention], unmapped, unused, patternsOnly,
  }
}

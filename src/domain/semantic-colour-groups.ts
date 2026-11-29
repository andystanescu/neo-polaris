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

export type SemanticTokenReview = {
  background: ColourToken | undefined
  ratios: readonly [number | undefined, number | undefined]
  threshold: number
  exempt: boolean
  unmapped: boolean
  components: ReadonlySet<string> | undefined
}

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

  const components = new Map<ColourToken, Set<string>>()
  const patternsAndLayouts = new Set<ColourToken>()
  for (const version of Object.values(project.versions)) {
    if (!version) continue
    for (const property of Object.values(version.properties)) {
      if (property.kind !== 'colours') continue
      if (version.kind !== 'component') {
        patternsAndLayouts.add(property.token)
        continue
      }
      const users = components.get(property.token) ?? new Set<string>()
      users.add(version.entityId)
      components.set(property.token, users)
    }
  }

  const light = resolveSemanticColours(colours, bindings)
  const dark = resolveSemanticColours(colours, bindings, 'dark')
  const paths = new Map([...semantic.keys()].map(token => [token.slice('colour.'.length).replaceAll('/', '.'), token]))
  const needsAttention = new Set<ColourToken>()
  const reviews = new Map<ColourToken, SemanticTokenReview>()
  function ratio(token: ColourToken, background: ColourToken | undefined, colours: Colours) {
    const foreground = colours[token]
    const backdrop = background && colours[background]
    return foreground && backdrop ? contrastRatio(foreground, backdrop) : undefined
  }
  let unmapped = 0
  for (const token of semantic.keys()) {
    const mapping = bindings[token]
    const missing = Boolean((mapping?.light && !colours[mapping.light]) || (mapping?.dark && !colours[mapping.dark]))
    const prefix = semanticPrefix(token)
    const name = token.slice('colour.'.length + prefix.length + 1)
    const threshold = prefix === 'text' ? 4.5 : prefix === 'icon' || (prefix === 'border' && checkedBorders.has(name)) ? 3 : 0
    const exempt = Boolean(threshold && name === 'disabled')
    const paired = name === 'on-brand' ? 'brand' : name === 'on-danger' ? 'danger'
      : name === 'nav' || name === 'nav-active' ? 'nav' : name === 'inverse' ? 'inverse'
      : name === 'brand-pressed' ? 'brand-subtle' : 'surface'
    const background = threshold ? paths.get(`bg.${paired}`) : undefined
    const ratios = [ratio(token, background, light), ratio(token, background, dark)] as const
    reviews.set(token, { background, ratios, threshold, exempt, unmapped: missing, components: components.get(token) })
    if (missing) {
      unmapped++
      needsAttention.add(token)
    } else if (threshold && !exempt) {
      const alternateBackgrounds = ['subtle', 'canvas'].map(name => paths.get(`bg.${name}`))
      if (ratios.some(value => value !== undefined && value < threshold) || alternateBackgrounds.some(background =>
        [light, dark].some(mode => (ratio(token, background, mode) ?? Infinity) < threshold))) needsAttention.add(token)
    }
  }

  const unused = [...semantic.keys()].filter(token => !components.has(token))
  const patternsOnly = unused.filter(token => patternsAndLayouts.has(token)).length
  return {
    groups: [...orderedPrefixes].map(prefix => {
      const tokens = groups.get(prefix) ?? []
      const name = (Object.hasOwn(names, prefix) ? names[prefix] : undefined) ?? groupLabels.get(prefix) ?? (displayPalette(prefix) || 'Other')
      return { prefix, name, tokens, review: tokens.filter(token => needsAttention.has(token)).length }
    }),
    needsAttention: [...needsAttention], unmapped, unused, patternsOnly, reviews, light, dark,
  }
}

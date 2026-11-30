import { colourTokenPath, contrastRatio, displayPalette, paletteShadeSteps, splitColours, type Colours, type Palette, type SemanticBindings } from './colours.ts'
import type { ColourToken } from './foundations.ts'
import type { Kind, Project } from './project.ts'
import { contrastPairRules, contrastTokenName, isMatrixPair } from './contrast-matrix.ts'

export type SemanticGroupNames = Readonly<Partial<Record<string, string>>>

export function removeSemanticColours({ colours, bindings, groups, excludedPairs }: {
  colours: Colours; bindings: SemanticBindings; groups: SemanticGroupNames; excludedPairs: readonly string[]
}, tokens: readonly ColourToken[], prefix?: string) {
  const removed = new Set(tokens)
  const nextColours = { ...colours }, nextBindings = { ...bindings }, nextGroups = { ...groups }
  for (const token of removed) {
    delete nextColours[token]
    delete nextBindings[token]
  }
  for (const [token, mapping] of Object.entries(nextBindings)) {
    if (!mapping?.background || !removed.has(mapping.background)) continue
    const { background, ...kept } = mapping
    if (Object.keys(kept).length) nextBindings[token as ColourToken] = kept
    else delete nextBindings[token as ColourToken]
  }
  const nextExclusions = excludedPairs.filter(key => {
    try {
      const pair = JSON.parse(key)
      return !Array.isArray(pair) || !pair.some(token => removed.has(token))
    } catch { return true }
  })
  if (prefix !== undefined) delete nextGroups[prefix]
  return { colours: nextColours, bindings: nextBindings, groups: nextGroups, excludedPairs: nextExclusions }
}

export function semanticPrefix(token: ColourToken) {
  const [prefix, ...rest] = colourTokenPath(token).split('/')
  return rest.length ? prefix?.toLowerCase() ?? '' : ''
}

export function tokenCount(count: number) {
  return `${count} ${count === 1 ? 'token' : 'tokens'}`
}

export function semanticColourEntries(entries: readonly [ColourToken, string][], colours: Colours, bindings: SemanticBindings) {
  const semantic = new Map(entries)
  for (const [key, mapping] of Object.entries(bindings)) {
    const token = key as ColourToken
    const value = colours[token]
    if ((mapping?.light || mapping?.dark || mapping?.darkDirect) && value) semantic.set(token, value)
  }
  return semantic
}

export function mappedShade(mapping: SemanticBindings[ColourToken], mode: 'light' | 'dark') {
  return mapping?.[mode]
}

export function semanticPrimitiveUsage(shades: ReadonlySet<ColourToken>, tokens: Iterable<ColourToken>, bindings: SemanticBindings) {
  return [...tokens].flatMap(token => {
    const lightShade = mappedShade(bindings[token], 'light'), darkShade = mappedShade(bindings[token], 'dark')
    const light = lightShade && shades.has(lightShade) ? lightShade : undefined
    const dark = darkShade && shades.has(darkShade) ? darkShade : undefined
    return light || dark ? [{ token, light, dark }] : []
  })
}

const groupLabels = new Map([['bg', 'Background'], ['text', 'Text'], ['border', 'Border'], ['icon', 'Icon']])
const checkedBorders = new Set(['control', 'focus', 'strong', 'brand', 'danger'])

export type SemanticTokenReview = {
  background: ColourToken | undefined
  defaultBackground: ColourToken | undefined
  excluded: boolean
  ratios: readonly [number | undefined, number | undefined]
  alternates: { background: ColourToken; ratio: number | undefined }[]
  contrastWarnings: readonly BackgroundContrastFailure[]
  threshold: number
  exempt: boolean
  unmapped: boolean
  components: ReadonlySet<string> | undefined
  patterns: ReadonlySet<string> | undefined
  layouts: ReadonlySet<string> | undefined
}

export type BackgroundContrastCheck = {
  foreground: ColourToken
  background: ColourToken
  mode: 'light' | 'dark'
  foregroundShade: ColourToken | undefined
  backgroundShade: ColourToken | undefined
  threshold: number
  ratio: number | undefined
}

type BackgroundContrastFailure = BackgroundContrastCheck & { ratio: number }

export function summariseBackgroundContrast(checks: readonly BackgroundContrastCheck[]) {
  const failures: BackgroundContrastFailure[] = []
  let passed = 0, unavailable = 0
  for (const check of checks) {
    const { ratio } = check
    if (ratio === undefined) unavailable++
    else if (ratio < check.threshold) failures.push({ ...check, ratio })
    else passed++
  }
  return { passed, unavailable, failures }
}

export function semanticColourGroups(semantic: ReadonlyMap<ColourToken, string>, colours: Colours,
  bindings: SemanticBindings, names: SemanticGroupNames, project: Project, primitives = splitColours(colours).palettes,
  excludedPairs: readonly string[] = []) {
  const pairRules = contrastPairRules(project, bindings, excludedPairs)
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

  const usage: Record<Kind, Map<ColourToken, Set<string>>> = { component: new Map(), pattern: new Map(), layout: new Map() }
  for (const version of Object.values(project.versions)) {
    if (!version) continue
    for (const property of Object.values(version.properties)) {
      if (property.kind !== 'colours') continue
      const bucket = usage[version.kind]
      const users = bucket.get(property.token) ?? new Set<string>()
      users.add(version.entityId)
      bucket.set(property.token, users)
    }
  }

  const palettes: Palette[] = []
  const primitiveColours = new Map<ColourToken, string>()
  for (const palette of primitives) {
    const shades: Palette['shades'] = {}
    for (const step of paletteShadeSteps(palette)) {
      const id: ColourToken = `colour.${palette.id}.${step}`
      const colour = palette.shades[step]
      if (!colour || semantic.has(id)) continue
      shades[step] = colour
      primitiveColours.set(id, colour)
    }
    if (Object.keys(shades).length) palettes.push({ id: palette.id, shades })
  }

  const light: Partial<Record<ColourToken, string>> = {}, dark: Partial<Record<ColourToken, string>> = {}
  for (const token of semantic.keys()) {
    const mapping = bindings[token]
    for (const [mode, values] of [['light', light], ['dark', dark]] as const) {
      const shade = mappedShade(mapping, mode)
      const colour = shade && primitiveColours.get(shade)
      if (colour) values[token] = colour
    }
  }
  const paths = new Map([...semantic.keys()].map(token => [colourTokenPath(token), token]))
  const backgrounds = groups.get('bg') ?? []
  const needsAttention = new Set<ColourToken>()
  const blockers = new Set<ColourToken>()
  const reviews = new Map<ColourToken, SemanticTokenReview>()
  const backgroundChecks: BackgroundContrastCheck[] = []
  function ratio(token: ColourToken, background: ColourToken | undefined, colours: Colours) {
    const foreground = colours[token]
    const backdrop = background && colours[background]
    return foreground && backdrop ? contrastRatio(foreground, backdrop) : undefined
  }
  let unmapped = 0
  for (const token of semantic.keys()) {
    const mapping = bindings[token]
    const missing = !light[token] || !dark[token]
    const prefix = semanticPrefix(token)
    const name = contrastTokenName(token)
    const threshold = prefix === 'text' ? 4.5 : prefix === 'icon' || (prefix === 'border' && checkedBorders.has(name)) ? 3 : 0
    const exempt = Boolean(threshold && name === 'disabled')
    const paired = name === 'on-brand' ? 'brand' : name === 'on-danger' ? 'danger'
      : name === 'nav' || name === 'nav-active' ? 'nav' : name === 'inverse' ? 'inverse'
      : name === 'brand-pressed' ? 'brand-subtle' : 'surface'
    const override = mapping?.background
    const defaultBackground = threshold ? paths.get(`bg/${paired}`) : undefined
    const background = threshold ? override ?? defaultBackground : undefined
    const defaultPair = background && pairRules(token, background)
    const excluded = defaultPair?.excluded ?? false
    const shouldCheck = (backdrop: ColourToken) => isMatrixPair(pairRules(token, backdrop))
    const ratios = defaultPair && isMatrixPair(defaultPair)
      ? [ratio(token, background, light), ratio(token, background, dark)] as const : [undefined, undefined] as const
    const alternates = []
    if (threshold && !exempt) for (const name of ['subtle', 'canvas']) {
      const alternate = paths.get(`bg/${name}`)
      if (!alternate || alternate === background || !shouldCheck(alternate)) continue
      const values = [ratio(token, alternate, light), ratio(token, alternate, dark)].filter(value => value !== undefined)
      alternates.push({ background: alternate, ratio: values.length === 2 ? Math.min(...values) : undefined })
    }
    const contrastWarnings: BackgroundContrastFailure[] = []
    reviews.set(token, { background, defaultBackground, excluded, ratios, alternates, contrastWarnings, threshold, exempt, unmapped: missing,
      components: usage.component.get(token), patterns: usage.pattern.get(token), layouts: usage.layout.get(token) })
    if (missing) unmapped++
    if (missing || (!exempt && !excluded && background && override && !colours[override])) blockers.add(token)
    if (blockers.has(token)) needsAttention.add(token)
    if (!threshold || exempt) continue
    for (const backdrop of backgrounds) {
      if (!shouldCheck(backdrop)) continue
      for (const [mode, values] of [['light', light], ['dark', dark]] as const) {
        const value = ratio(token, backdrop, values)
        const check = { foreground: token, background: backdrop, mode, ratio: value, threshold,
          foregroundShade: mappedShade(mapping, mode), backgroundShade: mappedShade(bindings[backdrop], mode) }
        backgroundChecks.push(check)
        if (value !== undefined && value < threshold) contrastWarnings.push({ ...check, ratio: value })
      }
    }
    if (contrastWarnings.length) needsAttention.add(token)
  }

  const unused = [...semantic.keys()].filter(token => !usage.component.has(token))
  const patternsOnly = unused.filter(token => usage.pattern.has(token) || usage.layout.has(token)).length
  return {
    groups: [...orderedPrefixes].map(prefix => {
      const tokens = groups.get(prefix) ?? []
      const name = (Object.hasOwn(names, prefix) ? names[prefix] : undefined) ?? groupLabels.get(prefix) ?? (displayPalette(prefix) || 'Other')
      return { prefix, name, tokens, review: tokens.filter(token => needsAttention.has(token)).length }
    }),
    needsAttention: [...needsAttention], unmapped, unused, patternsOnly, reviews, blockers, light, dark, palettes, primitiveColours,
    backgrounds, backgroundChecks,
  }
}

import { contrastRatio, type SemanticBindings } from './colours.ts'
import type { ColourToken } from './foundations.ts'
import type { ComponentVersion, Project, Version } from './project.ts'
import type { semanticColourGroups } from './semantic-colour-groups.ts'

export const matrixGroups = { text: 'Text', icon: 'Icons', border: 'Borders' } as const
export const matrixModes = { light: 'Light', dark: 'Dark' } as const
export type MatrixGroup = keyof typeof matrixGroups
export type MatrixMode = keyof typeof matrixModes
export type MatrixData = ReturnType<typeof semanticColourGroups>
type Usage = { name: string; href: string; count: number }
export type MatrixPair = {
  key: string; foreground: ColourToken; background: ColourToken; group: MatrixGroup
  threshold: number; exempt: boolean; declared: boolean; excluded: boolean; usage: Usage[]
  ratios: Record<MatrixMode, number | undefined>
}
export type MatrixResult = 'fails' | 'close' | 'pass' | 'exempt' | 'unavailable'
export const matrixResults: Record<MatrixResult, string> = {
  fails: 'Below AA', close: 'Just', pass: 'Pass', exempt: 'No minimum', unavailable: 'Unavailable',
}

export type MatrixFix = { foreground: ColourToken; mode: MatrixMode; shade: ColourToken }

const neutral = ['canvas', 'surface', 'subtle']
export const contrastTokenName = (token: ColourToken) => token.split(/[./]/).at(-1) ?? ''
export const matrixPairKey = (foreground: ColourToken, background: ColourToken) => JSON.stringify([foreground, background])

const backgroundGroups = [
  { id: 'surfaces', label: 'Surfaces', order: ['canvas', 'surface', 'surface-raised', 'subtle', 'neutral-subtle'] },
  { id: 'states', label: 'Interaction states', order: ['hover', 'pressed', 'disabled'] },
  { id: 'brand', label: 'Brand', order: ['brand', 'brand-hover', 'brand-pressed', 'brand-subtle'], match: /^brand-/ },
  { id: 'status', label: 'Status', order: ['success-subtle', 'warning-subtle', 'danger-subtle', 'info-subtle', 'danger', 'danger-hover'], match: /^(success|warning|danger|error|info)(-|$)/ },
  { id: 'navigation', label: 'Navigation', order: ['nav', 'nav-hover', 'nav-active'], match: /^(nav|navigation)(-|$)/ },
  { id: 'controls', label: 'Controls', order: [], match: /^(input|control|field)(-|$)/ },
  { id: 'overlays', label: 'Dark and overlays', order: ['inverse', 'overlay'], match: /^(inverse|dark|overlay|scrim)(-|$)/ },
] as const satisfies readonly { id: string; label: string; order: readonly string[]; match?: RegExp }[]

export function matrixBackgroundGroups(backgrounds: readonly ColourToken[]) {
  const remaining = new Set(backgrounds)
  const grouped = backgroundGroups.map(({ id, label, order, ...rules }) => {
    const exact = order.flatMap(name => [...remaining].filter(token => contrastTokenName(token) === name))
    const matching = 'match' in rules ? [...remaining].filter(token => rules.match.test(contrastTokenName(token))) : []
    const tokens = [...new Set([...exact, ...matching])]
    for (const token of tokens) remaining.delete(token)
    return { id, label, tokens }
  })
  grouped[0]?.tokens.push(...remaining)
  return grouped.filter(group => group.tokens.length > 0)
}

export type MatrixBackgroundGroup = ReturnType<typeof matrixBackgroundGroups>[number]

function declaredBackgrounds(name: string) {
  if (name === 'on-brand') return ['brand', 'brand-hover', 'brand-pressed']
  if (name === 'on-danger') return ['danger', 'danger-hover']
  if (name === 'nav' || name === 'nav-active') return ['nav']
  if (name === 'inverse') return ['inverse']
  if (name === 'brand-pressed') return ['brand-subtle', 'pressed']
  if (name === 'disabled') return [...neutral, 'disabled']
  if (name === 'primary') return [...neutral, 'pressed']
  if (name === 'brand') return [...neutral, 'brand-subtle']
  if (['success', 'warning', 'danger', 'info'].includes(name)) return [...neutral, name + '-subtle']
  return neutral
}

export function componentContrastPairs(version: ComponentVersion) {
  const style = (name: string) => {
    const property = version.properties[version.structure.styles[name] ?? '']
    return property?.kind === 'colours' ? property.token : undefined
  }
  const background = style('backgroundColor') ?? style('background-color') ?? style('background')
  if (!background) return []
  const foregrounds = new Set(['color', 'fill', 'stroke', 'borderColor', 'border-color', 'outlineColor'].map(style))
  return [...foregrounds].flatMap(foreground => foreground && foreground !== background
    ? [{ foreground, background, key: matrixPairKey(foreground, background) }] : [])
}

function trackUsage(project: Project) {
  const uses = new Map<string, Map<string, Usage>>()
  const placed = new Set<string>()
  const latest = new Map<string, Version>()
  for (const version of Object.values(project.versions)) {
    if (!version || project.entities[version.entityId]?.kind !== version.kind) continue
    const previous = latest.get(version.entityId)
    if (!previous || version.number.localeCompare(previous.number, 'en', { numeric: true }) > 0) latest.set(version.entityId, version)
  }
  function record(version: ComponentVersion, sourceId: string, area: 'components' | 'layouts') {
    for (const { key } of componentContrastPairs(version)) {
      const entries = uses.get(key) ?? new Map<string, Usage>()
      const href = `#${area}/${encodeURIComponent(sourceId)}`
      const entry = entries.get(href) ?? { href, name: project.entities[sourceId]?.name ?? sourceId, count: 0 }
      entry.count++
      entries.set(href, entry)
      uses.set(key, entries)
    }
  }
  for (const layout of latest.values()) {
    if (layout.kind !== 'layout') continue
    for (const item of layout.regions.flatMap(region => region.items)) {
      const child = project.versions[item.versionId]
      const components = child?.entityId !== item.entityId || child.kind !== item.kind ? [] : child.kind === 'component' ? [child]
        : child.kind === 'pattern' ? child.regions.flatMap(region => region.items.flatMap(ref => {
          const component = project.versions[ref.versionId]
          return component?.kind === 'component' && component.entityId === ref.entityId ? [component] : []
        })) : []
      for (const component of components) {
        placed.add(component.id)
        record(component, layout.entityId, 'layouts')
      }
    }
  }
  for (const version of latest.values()) {
    if (version.kind === 'component' && !placed.has(version.id)) record(version, version.entityId, 'components')
  }
  return uses
}

export function contrastPairRules(project: Project, bindings: SemanticBindings, exclusions: readonly string[]) {
  const uses = trackUsage(project)
  const excluded = new Set(exclusions)
  return (foreground: ColourToken, background: ColourToken) => {
    const key = matrixPairKey(foreground, background)
    const notAllowed = excluded.has(key)
    return {
      key, excluded: notAllowed,
      declared: !notAllowed && (bindings[foreground]?.background === background ||
        declaredBackgrounds(contrastTokenName(foreground)).includes(contrastTokenName(background))),
      usage: [...(uses.get(key)?.values() ?? [])],
    }
  }
}

export function buildContrastMatrix(data: MatrixData, bindings: SemanticBindings, project: Project, exclusions: readonly string[]) {
  const pairRules = contrastPairRules(project, bindings, exclusions)
  const pairs = new Map<string, MatrixPair>()
  const mappedInBothModes = (token: ColourToken) => Boolean(data.light[token] && data.dark[token])
  const backgrounds = data.backgrounds.filter(mappedInBothModes)
  const foregrounds: Record<MatrixGroup, readonly ColourToken[]> = { text: [], icon: [], border: [] }
  for (const group of ['text', 'icon', 'border'] as const) {
    foregrounds[group] = data.groups.find(entry => entry.prefix === group)?.tokens.filter(mappedInBothModes) ?? []
    for (const foreground of foregrounds[group]) {
      const name = contrastTokenName(foreground)
      const review = data.reviews.get(foreground)
      const threshold = group === 'text' ? 4.5 : 3
      const exempt = name === 'disabled' || (group === 'border' && !review?.threshold)
      for (const background of backgrounds) {
        const rule = pairRules(foreground, background)
        const ratio = (mode: MatrixMode) => {
          const front = data[mode][foreground], back = data[mode][background]
          return front && back ? contrastRatio(front, back) : undefined
        }
        pairs.set(rule.key, {
          ...rule, foreground, background, group, threshold, exempt,
          ratios: rule.excluded ? { light: undefined, dark: undefined } : { light: ratio('light'), dark: ratio('dark') },
        })
      }
    }
  }
  const groups = matrixBackgroundGroups(backgrounds)
  return { foregrounds, pairs, backgroundGroups: groups, backgrounds: groups.flatMap(group => group.tokens) }
}

export function isMatrixPair(pair: Pick<MatrixPair, 'excluded' | 'declared' | 'usage'>) {
  return !pair.excluded && (pair.declared || pair.usage.length > 0)
}

export function matrixUsageCount(pair: MatrixPair) {
  return pair.usage.reduce((count, use) => count + use.count, 0)
}

export function previewMatrixFix(data: MatrixData, bindings: SemanticBindings, fix: MatrixFix | undefined) {
  const colour = fix && data.primitiveColours.get(fix.shade)
  if (!fix || !colour) return { data, bindings }
  return {
    data: { ...data, [fix.mode]: { ...data[fix.mode], [fix.foreground]: colour } },
    bindings: { ...bindings, [fix.foreground]: { ...bindings[fix.foreground], [fix.mode]: fix.shade } },
  }
}

export function matrixResult(pair: MatrixPair, mode: MatrixMode): MatrixResult {
  const ratio = pair.ratios[mode]
  if (ratio === undefined) return 'unavailable'
  if (pair.exempt) return 'exempt'
  if (ratio < pair.threshold) return 'fails'
  return ratio < pair.threshold + 0.5 ? 'close' : 'pass'
}

export function summariseMatrix(pairs: Iterable<MatrixPair>, mode: MatrixMode) {
  const totals = { fails: 0, close: 0, pass: 0, exempt: 0, unavailable: 0 }
  for (const pair of pairs) if (isMatrixPair(pair)) totals[matrixResult(pair, mode)]++
  return totals
}

export function matrixPair(pairs: ReadonlyMap<string, MatrixPair>, foreground: ColourToken, background: ColourToken) {
  return pairs.get(matrixPairKey(foreground, background))
}

export function matrixVisibleRows(rows: readonly ColourToken[], columns: readonly ColourToken[], pairs: ReadonlyMap<string, MatrixPair>, filtered: boolean) {
  return filtered ? rows.filter(foreground => columns.some(background => {
    const pair = matrixPair(pairs, foreground, background)
    return pair && isMatrixPair(pair)
  })) : rows
}

export function suggestMatrixShade(selected: MatrixPair, mode: MatrixMode, data: MatrixData, bindings: SemanticBindings,
  pairs: Iterable<MatrixPair>) {
  const background = data[mode][selected.background]
  const current = bindings[selected.foreground]?.[mode]
  if (!background || !current || selected.exempt || matrixResult(selected, mode) !== 'fails') return
  const passing = [...pairs].filter(pair => pair.foreground === selected.foreground && isMatrixPair(pair) &&
    ['pass', 'close'].includes(matrixResult(pair, mode)))
  const currentPalette = current.slice(0, current.lastIndexOf('.'))
  const currentStep = Number(contrastTokenName(current))
  return [...data.primitiveColours].flatMap(([shade, hex]) => {
    const ratio = contrastRatio(hex, background)
    if (ratio === undefined || ratio < selected.threshold || passing.some(pair => {
      const backdrop = data[mode][pair.background]
      return backdrop && (contrastRatio(hex, backdrop) ?? 0) < pair.threshold
    })) return []
    return [{ shade, ratio, samePalette: shade.startsWith(currentPalette + '.'), distance: Math.abs(Number(contrastTokenName(shade)) - currentStep) }]
  }).sort((a, b) => Number(b.samePalette) - Number(a.samePalette) || a.distance - b.distance || b.ratio - a.ratio)[0]
}

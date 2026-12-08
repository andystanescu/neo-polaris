import { foundationGroupLabel, foundationTokenGroup, foundationTokenLabel, foundationTokenPrefixes } from './catalogue.ts'
import type { Documentation } from './documentation.ts'
import type { Foundations } from './foundations.ts'
import type { Project } from './project.ts'

export const dimensionKinds = ['spacing', 'sizes', 'radii'] as const
export type DimensionKind = typeof dimensionKinds[number]
export const dimensionLabels = { spacing: 'Spacing', sizes: 'Size', radii: 'Radius' } as const
export type DimensionStep = { id: string; name: string; factor: number; lockedValue?: number }
export type DimensionSettings = {
  base: number
  steps: readonly DimensionStep[]
  mappings: Readonly<Record<DimensionKind, Readonly<Record<string, string>>>>
  groups?: Partial<Record<DimensionKind, readonly string[]>>
  documentation?: Documentation
}
export type DimensionVersion = { savedAt: string; settings: DimensionSettings; publishedAt?: string }
type NumericFoundations = Pick<Foundations, DimensionKind>
export type DimensionsDraft = { settings: DimensionSettings; baseline: NumericFoundations }
const defaultSteps: readonly DimensionStep[] = [
  ['0', 0], ['2xs', .5], ['xs', 1], ['sm', 2], ['md', 3], ['lg', 4], ['xl', 5],
  ['2xl', 6], ['3xl', 8], ['4xl', 10], ['5xl', 12], ['6xl', 16],
].map(([name, factor]) => ({ id: String(name), name: String(name), factor: Number(factor) }))

export function dimensionValue(step: DimensionStep, base: number) {
  return step.lockedValue ?? Number((step.factor * base).toFixed(8))
}

export function orderedDimensionSteps({ steps, base }: Pick<DimensionSettings, 'steps' | 'base'>) {
  return [...steps].sort((a, b) => dimensionValue(a, base) - dimensionValue(b, base))
}

export function orderedDimensionTokens(settings: DimensionSettings, kind: DimensionKind) {
  const values = new Map(settings.steps.map(step => [step.id, dimensionValue(step, settings.base)]))
  return Object.entries(settings.mappings[kind]).sort(([, a], [, b]) =>
    (values.get(a) ?? Infinity) - (values.get(b) ?? Infinity))
}

export function addDimensionStep(settings: DimensionSettings, name: string, value: number, locked = true): DimensionSettings {
  let id = name
  let suffix = 2
  while (settings.steps.some(step => step.id === id)) id = name + '-' + suffix++
  const step = {
    id, name, factor: value / settings.base, ...(locked ? { lockedValue: value } : {}),
  }
  return { ...settings, steps: orderedDimensionSteps({ base: settings.base, steps: [...settings.steps, step] }) }
}

export function openDimensions(foundations: NumericFoundations, saved?: DimensionSettings): DimensionSettings {
  const mappings = { spacing: {}, sizes: {}, radii: {} } as Record<DimensionKind, Record<string, string>>
  let settings: DimensionSettings = { base: 4, steps: defaultSteps, ...saved, mappings }
  for (const kind of dimensionKinds) {
    for (const [token, value] of Object.entries(foundations[kind] ?? {})) {
      if (value === undefined || !Number.isFinite(value) || value < 0) continue
      const matches = (step: DimensionStep) => dimensionValue(step, settings.base) === value
      const previous = saved?.mappings[kind]?.[token]
      let step = settings.steps.find(step => previous === step.id && matches(step)) ?? settings.steps.find(matches)
      if (!step) {
        const name = value + 'px'
        if (settings.steps.some(existing => existing.name === name)) {
          let suffix = 2
          while (settings.steps.some(existing => existing.name === `${name}-${suffix}`)) suffix++
          settings = addDimensionStep(settings, `${name}-${suffix}`, value)
        } else settings = addDimensionStep(settings, name, value)
        step = settings.steps.find(matches)!
      }
      mappings[kind][token] = step.id
    }
  }
  return settings
}

export function dimensionTokenValue(settings: DimensionSettings, kind: DimensionKind, token: string) {
  const id = Object.hasOwn(settings.mappings[kind], token) ? settings.mappings[kind][token] : undefined
  const step = id === undefined ? undefined : settings.steps.find(step => step.id === id)
  return step && dimensionValue(step, settings.base)
}

export function dimensionOrderIssue(settings: DimensionSettings) {
  const { base, steps } = settings
  return steps.slice(1).findIndex((step, index) => dimensionValue(steps[index]!, base) >= dimensionValue(step, base)) + 1
}

export function resolveDimensions(settings: DimensionSettings): Required<NumericFoundations> {
  const stepValues = new Map(settings.steps.map(step => [step.id, dimensionValue(step, settings.base)]))
  const group = (kind: DimensionKind) => Object.fromEntries(Object.entries(settings.mappings[kind])
    .flatMap(([id, step]) => {
      const value = stepValues.get(step)
      return value === undefined ? [] : [[id, value]]
    }))
  return { spacing: group('spacing'), sizes: group('sizes'), radii: group('radii') }
}

export function recoverDimensionsDraft(draft: DimensionsDraft, foundations: NumericFoundations) {
  const values = resolveDimensions(draft.settings)
  for (const kind of dimensionKinds) {
    const old: Readonly<Partial<Record<string, number>>> = draft.baseline[kind] ?? {}
    const saved: Readonly<Partial<Record<string, number>>> = foundations[kind] ?? {}
    const next: Partial<Record<string, number>> = { ...values[kind] }
    for (const token of new Set([...Object.keys(old), ...Object.keys(saved)])) {
      if (old[token] === saved[token] || next[token] !== old[token]) continue
      const imported = saved[token]
      if (imported === undefined) delete next[token]
      else next[token] = imported
    }
    Object.assign(values, { [kind]: next })
  }
  return openDimensions(values, draft.settings)
}

export function dimensionTokenGroup(kind: DimensionKind, token: string) {
  const explicit = foundationTokenGroup(kind, token)
  if (explicit) return explicit.toLowerCase()
  const name = token.replace(foundationTokenPrefixes[kind] + '.', '').toLowerCase()
  if (kind === 'sizes') return /^(?:control|target)/.test(name) ? 'controls' : /^icon/.test(name) ? 'icons'
    : /^avatar/.test(name) ? 'avatars' : /^(?:stroke|border|focus-ring)/.test(name) ? 'strokes' : ''
  if (kind === 'spacing') return /^(inset|stack|inline|gap|section)-/.exec(name)?.[1] ?? ''
  return ''
}

export function dimensionGroups(settings: DimensionSettings, kind: DimensionKind) {
  const groups = new Map((settings.groups?.[kind] ?? []).map(group => [group, [] as string[]]))
  for (const token of Object.keys(settings.mappings[kind])) {
    const group = dimensionTokenGroup(kind, token)
    const tokens = groups.get(group) ?? []
    tokens.push(token)
    groups.set(group, tokens)
  }
  const ranks = new Map(orderedDimensionTokens(settings, kind).map(([token], index) => [token, index]))
  for (const tokens of groups.values()) tokens.sort((a, b) => ranks.get(a)! - ranks.get(b)!)
  return [...groups].map(([id, tokens]) => ({ id, name: id ? foundationGroupLabel(id) : 'Other', tokens }))
}

export function dimensionUsage(project: Project, kind: DimensionKind, token: string) {
  const users = new Set<string>()
  for (const version of Object.values(project.versions)) {
    if (!version) continue
    if (Object.values(version.properties).some(property => property.kind === kind && property.token === token) ||
      kind === 'spacing' && version.kind !== 'component' && version.regions.some(region =>
        region.base.gap === token || region.responsive.some(rule => rule.gap === token))) users.add(version.entityId)
  }
  return [...users].map(id => project.entities[id]?.name ?? id).sort()
}

export function rawDimensions(project: Project, kind: DimensionKind) {
  const matchStyle = { spacing: /^(?:padding|margin|gap|rowGap|columnGap)/i, sizes: /(?:width|height|outlineWidth|borderWidth)$/i, radii: /radius$/i }
  const values = new Map<number, Set<string>>()
  for (const version of Object.values(project.versions)) {
    if (version?.kind !== 'component') continue
    for (const [style, name] of Object.entries(version.structure.styles)) {
      const property = version.properties[name]
      if (!matchStyle[kind].test(style) || property?.kind !== 'text') continue
      const raw = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(property.value)
      if (!raw) continue
      const value = Number(raw[1])
      const users = values.get(value) ?? new Set()
      users.add(project.entities[version.entityId]?.name ?? version.entityId)
      values.set(value, users)
    }
  }
  return [...values].map(([value, users]) => ({ value, users: [...users] })).sort((a, b) => b.users.length - a.users.length || a.value - b.value)
}

export function dimensionDownload(settings: DimensionSettings) {
  const scale = Object.fromEntries(orderedDimensionSteps(settings).map(step => ['scale/' + step.name, dimensionValue(step, settings.base)]))
  const stepNames = new Map(settings.steps.map(step => [step.id, 'scale/' + step.name]))
  const exports = dimensionKinds.map(kind => {
    const aliases = new Map(orderedDimensionTokens(settings, kind).flatMap(([id, step]) => {
      const name = stepNames.get(step)
      return name ? [[foundationTokenPrefixes[kind] + '/' + foundationTokenLabel(kind, id), name] as const] : []
    }))
    const rows = [...aliases].map(([id, name]) => `  ${JSON.stringify(id)}: scale[${JSON.stringify(name)}],`)
    return [`export const ${kind} = {`, ...rows, '} as const'].join('\n')
  })
  return ['// Values are measured in pixels. Spacing, sizes and radii share the scale.',
    'export const scale = ' + JSON.stringify(scale, null, 2) + ' as const', '', exports.join('\n\n'), ''].join('\n')
}

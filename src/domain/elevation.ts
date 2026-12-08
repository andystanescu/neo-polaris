import { foundationGroupLabel, foundationTokenLabel } from './catalogue.ts'
import { contrastRatio, resolveSemanticColours, type SemanticBindings } from './colours.ts'
import type { ColourToken, Foundations } from './foundations.ts'
import type { Project } from './project.ts'
import type { Documentation } from './documentation.ts'

export type ShadowLayer = { x: number; y: number; blur: number; spread: number; colour: string; opacity: number; hidden?: boolean; inset?: boolean }
export type ElevationEntry = { id: string; name: string; level?: number; layers: readonly ShadowLayer[]; darkSurface: string; darkOpacity: number; original?: string }
export type ElevationVersion = {
  savedAt: string; entries: readonly ElevationEntry[]; baseline: readonly ElevationEntry[]
  publishedAt?: string; values?: Readonly<Record<string, string>>; documentation?: Documentation
}
export type ElevationDraft = { entries: readonly ElevationEntry[]; baseline: readonly ElevationEntry[]; documentation?: Documentation }
export type ElevationCheck = { label: string; value: string; result: 'pass' | 'fail' | 'warning' | 'info' }

const navy = 'colour.navy.950'
const glow = 'colour.orange.500'
const darkCanvas = '#0d1626'
const defaultSurfaces: Record<string, string> = { 'colour.bg.surface': '#152137', 'colour.bg.surface-raised': '#1f2c45' }

export function elevationPath(id: string) {
  return 'elevation/' + foundationTokenLabel('elevation', id)
}

export function elevationName(id: string, entries: readonly ElevationEntry[] = []) {
  return entries.find(entry => entry.id === id)?.name.trim() || foundationTokenLabel('elevation', id)
}

export function shadowLayer(y = 4, blur = 8, opacity = 8): ShadowLayer {
  return { x: 0, y, blur, spread: 0, colour: navy, opacity }
}

const levelNames = ['Flat', 'Card', 'Raised', 'Floating', 'Overlay']
const starterLayers: readonly (readonly ShadowLayer[])[] = [
  [], [shadowLayer(2, 6, 4), shadowLayer(1, 3, 6)], [shadowLayer(4, 12, 10), shadowLayer(2, 6, 6)],
  [shadowLayer(12, 32, 16), shadowLayer(4, 8, 8)], [shadowLayer(20, 48, 20), shadowLayer(8, 16, 10)],
]
export const starterElevation: readonly ElevationEntry[] = [
  ...levelNames.map((name, level) => ({
    id: 'elevation.' + level, name, level, layers: starterLayers[level]!,
    darkSurface: level < 2 ? 'colour.bg.surface' : 'colour.bg.surface-raised', darkOpacity: 2,
  })),
  { id: 'elevation.brand-glow', name: 'Brand glow',
    layers: [{ ...shadowLayer(6, 18, 28), colour: glow }], darkSurface: '', darkOpacity: 1 },
]

function shadowExtent(entry: ElevationEntry) {
  if (!entry.layers.length && entry.original && entry.original !== 'none') return Infinity
  return Math.max(0, ...entry.layers.filter(layer => !layer.hidden && layer.opacity > 0)
    .map(layer => Math.hypot(layer.x, layer.y) + layer.blur + layer.spread))
}

export function orderedElevationEntries(entries: readonly ElevationEntry[]) {
  return [...entries].sort((a, b) => {
    if (a.level !== undefined || b.level !== undefined) return (a.level ?? Infinity) - (b.level ?? Infinity)
    return shadowExtent(a) - shadowExtent(b)
  })
}

function splitShadow(value: string, delimiter: RegExp) {
  let depth = 0
  let start = 0
  const parts: string[] = []
  for (let index = 0; index < value.length; index++) {
    const character = value[index]!
    if (character === '(') depth++
    if (character === ')') depth--
    if (!depth && delimiter.test(character)) {
      if (index > start) parts.push(value.slice(start, index).trim())
      start = index + 1
    }
  }
  if (start < value.length) parts.push(value.slice(start).trim())
  return parts.filter(Boolean)
}

function parseShadow(value: string): ShadowLayer[] {
  if (value.trim().toLowerCase() === 'none') return []
  const layers = splitShadow(value, /,/).map(part => {
    const fields = splitShadow(part, /\s/)
    const lengths = fields.filter(field => /^-?(?:\d+\.?\d*|\.\d+)px$/i.test(field) || /^-?0(?:\.0+)?$/.test(field))
    const rest = fields.filter(field => !lengths.includes(field) && field.toLowerCase() !== 'inset')
    if (lengths.length < 2 || lengths.length > 4 || rest.length > 1) return undefined
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths.map(Number.parseFloat)
    const source = rest[0] ?? 'currentColor'
    const hex = /^#([a-f\d]{3}|[a-f\d]{6})([a-f\d]{1,2})$/i.exec(source)
    const alpha = hex && (hex[1]!.length === 3 ? hex[2]!.length === 1 : hex[2]!.length === 2) ? hex[2] : undefined
    return { x, y, blur, spread, colour: alpha ? '#' + hex![1] : source,
      opacity: alpha ? Math.round(parseInt(alpha, 16) / (alpha.length === 1 ? 15 : 255) * 10000) / 100 : 100,
      ...(fields.some(field => field.toLowerCase() === 'inset') ? { inset: true } : {}) }
  })
  return layers.every(layer => layer !== undefined) ? layers : []
}

function importedElevation(values: NonNullable<Foundations['elevation']>) {
  const levels = new Set<number>()
  return Object.entries(values).map(([id, original]): ElevationEntry => {
    const label = foundationTokenLabel('elevation', id)
    const name = label.split('/').at(-1) ?? label
    const number = /^\d+$/.test(name) ? Number(name) : levelNames.findIndex(level => level.toLowerCase() === name.toLowerCase())
    const level = number >= 0 && Number.isSafeInteger(number) && !levels.has(number) ? number : undefined
    if (level !== undefined) levels.add(level)
    return { id, original, name: (level !== undefined ? levelNames[level] : undefined) ?? foundationGroupLabel(label),
      ...(level !== undefined ? { level } : {}), layers: parseShadow(original),
      darkSurface: level === undefined ? '' : level < 2 ? 'colour.bg.surface' : 'colour.bg.surface-raised', darkOpacity: 1 }
  })
}

export function mergeElevation(base: readonly ElevationEntry[], edited: readonly ElevationEntry[], updated: readonly ElevationEntry[]) {
  const previous = new Map(base.map(entry => [entry.id, entry]))
  const current = new Map(updated.map(entry => [entry.id, entry]))
  return [...edited.flatMap(entry => {
    const old = previous.get(entry.id)
    if (!old || JSON.stringify(old) !== JSON.stringify(entry)) return [entry]
    const next = current.get(entry.id)
    return next ? [next] : []
  }), ...updated.filter(entry => !previous.has(entry.id) && !edited.some(item => item.id === entry.id))]
}

export function openElevation(foundations: Foundations, history: readonly ElevationVersion[] = [],
  published?: ElevationVersion, draft?: ElevationDraft) {
  const imported = importedElevation(foundations.elevation ?? {}).map(entry => {
    const existing = published?.entries.find(item => item.id === entry.id)
    return existing && published?.values?.[entry.id] === entry.original ? existing : entry
  })
  const version = history[0]
  const starting = !imported.length ? starterElevation : imported.some(entry => entry.level !== undefined)
    ? imported : [...starterElevation.filter(entry => entry.level !== undefined), ...imported]
  const saved = version ? mergeElevation(version.baseline, version.entries, imported) : starting
  return { saved, live: imported, ...(draft ? { draft: mergeElevation(draft.baseline, draft.entries, saved) } : {}) }
}

export function elevationColours(foundations: Foundations, bindings: SemanticBindings = {}) {
  return { [navy]: darkCanvas, [glow]: '#f97316', ...resolveSemanticColours(foundations.colours, bindings, 'dark') }
}

export function surfaceOptions(colours: Readonly<Record<string, string | undefined>>) {
  return { ...defaultSurfaces, ...Object.fromEntries(Object.entries(colours).filter(([token, value]) =>
    value && /^colour\.(?:bg|background|surface)(?:[./]|$)/i.test(token))) }
}

export function shadowCss(entry: ElevationEntry, colours: Readonly<Record<string, string | undefined>>, mode: 'light' | 'dark') {
  if (entry.original !== undefined && (mode === 'light' || entry.darkOpacity === 1 || !entry.layers.length)) return entry.original
  return entry.layers.filter(layer => !layer.hidden).map(layer => {
    const colour = Object.hasOwn(colours, layer.colour) ? colours[layer.colour] : layer.colour
    const opacity = Math.min(layer.opacity * (mode === 'dark' ? entry.darkOpacity : 1), 100)
    return (layer.inset ? 'inset ' : '') + [layer.x, layer.y, layer.blur, layer.spread].map(value => value + 'px').join(' ') + ' ' +
      (opacity === 100 ? colour : 'color-mix(in srgb, ' + colour + ' ' + opacity + '%, transparent)')
  }).join(', ') || 'none'
}

export function elevationValues(entries: readonly ElevationEntry[], foundations: Foundations, mode: 'light' | 'dark' = 'light',
  bindings: SemanticBindings = {}) {
  const colours = elevationColours(foundations, bindings)
  return Object.fromEntries(entries.map(entry => [entry.id, shadowCss(entry, colours, mode)]))
}

export function darkSurfaceColor(entry: ElevationEntry, colours: Readonly<Record<string, string | undefined>>) {
  return surfaceOptions(colours)[entry.darkSurface || 'colour.bg.surface'] ?? defaultSurfaces['colour.bg.surface']!
}

export function elevationChecks(entry: ElevationEntry, entries: readonly ElevationEntry[],
  colours: Readonly<Record<string, string | undefined>>): ElevationCheck[] {
  const ordered = orderedElevationEntries(entries.filter(item => item.level !== undefined))
  const key = (item: ElevationEntry) => item.layers.find(layer => !layer.hidden)
  const index = ordered.indexOf(entry)
  const layer = key(entry)
  const checks: ElevationCheck[] = []
  for (const [other, higher] of [[ordered[index - 1], true], [ordered[index + 1], false]] as const) {
    if (index < 0 || !other) continue
    const neighbour = key(other)
    if ((!layer && entry.original && entry.original !== 'none') || (!neighbour && other.original && other.original !== 'none')) {
      checks.push({ label: 'Order against level ' + other.level, value: 'Imported CSS', result: 'info' })
      continue
    }
    const [y, blur, otherY, otherBlur] = [layer?.y ?? 0, layer?.blur ?? 0, neighbour?.y ?? 0, neighbour?.blur ?? 0]
    const pass = higher ? y > otherY && blur > otherBlur : y < otherY && blur < otherBlur
    checks.push({ label: (higher ? 'Stronger than level ' : 'Weaker than level ') + other.level,
      value: 'Y ' + y + ' / ' + otherY + ' · blur ' + blur + ' / ' + otherBlur, result: pass ? 'pass' : 'fail' })
  }
  if (entry.level !== undefined) {
    const ratio = contrastRatio(darkSurfaceColor(entry, colours), darkCanvas)
    checks.push({ label: 'Dark surface on canvas', value: ratio ? ratio.toFixed(2) + ':1' : 'Unavailable',
      result: ratio === undefined ? 'info' : ratio >= 1.2 ? 'pass' : entry.level >= 2 ? 'fail' : 'warning' })
    if (layer && (colours[layer.colour] ?? layer.colour).toLowerCase() === darkCanvas) {
      checks.push({ label: 'Shadow alone in dark', value: 'Faint', result: 'warning' })
    }
  }
  return checks
}

export function elevationUsers(project: Project, id: string) {
  const versions = Object.values(project.versions).filter(version => version !== undefined)
  const uses = new Set(versions.filter(version =>
    Object.values(version.properties).some(value => value.kind === 'elevation' && value.token === id)).map(version => version.id))
  // Patterns and layouts can inherit the token through their pinned version references.
  for (const kind of ['pattern', 'layout'] as const) {
    for (const version of versions) {
      if (version.kind === kind && version.regions.some(region => region.items.some(item => uses.has(item.versionId)))) uses.add(version.id)
    }
  }
  return Object.values(project.entities).filter(entity => entity && versions.some(version =>
    version.entityId === entity.id && uses.has(version.id))).filter(entity => entity !== undefined)
}

export function elevationReactDownload(entries: readonly ElevationEntry[], foundations: Foundations, bindings: SemanticBindings) {
  const colours = elevationColours(foundations, bindings)
  const data = Object.fromEntries(orderedElevationEntries(entries).map(entry => [elevationPath(entry.id), {
    light: { boxShadow: shadowCss(entry, colours, 'light') },
    dark: { boxShadow: shadowCss(entry, colours, 'dark'),
      ...(entry.darkSurface ? { backgroundColor: darkSurfaceColor(entry, colours) } : {}) },
  }]))
  return { name: 'polaris-elevation.ts', source: [
    "import type { CSSProperties } from 'react'", '',
    '// Spread the chosen mode onto a component’s style prop. Keep a visible edge in forced colours.',
    'export const elevation = ' + JSON.stringify(data, null, 2) +
      " as const satisfies Record<string, Record<'light' | 'dark', CSSProperties>>", '',
  ].join('\n') }
}

export function publishedElevation(history: readonly ElevationVersion[] = []) {
  return history.filter(version => version.publishedAt).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!))
}

export type DarkElevationStyles = Readonly<Record<string, { boxShadow: string; backgroundColor?: string }>>

export function elevationDarkStyles(foundations: Foundations, bindings: SemanticBindings, version?: ElevationVersion): DarkElevationStyles {
  const colours = elevationColours(foundations, bindings)
  return Object.fromEntries((version?.entries ?? []).flatMap(entry => {
    const released = version?.values?.[entry.id]
    return released !== undefined && released === foundations.elevation?.[entry.id]
      ? [[entry.id, { boxShadow: missingElevationColour(entry, colours) ? released : shadowCss(entry, colours, 'dark'),
        ...(entry.darkSurface ? { backgroundColor: darkSurfaceColor(entry, colours) } : {}) }]] : []
  }))
}

export function missingElevationColour(entry: ElevationEntry, colours: Readonly<Record<string, string | undefined>>) {
  return entry.layers.find(layer => !layer.hidden && layer.colour.startsWith('colour.') && !colours[layer.colour])?.colour
}

export function elevationSurfaceLabel(id: string) {
  return id.replace(/^colour\./, '').replaceAll('.', '/')
}

export function elevationColourOptions(colours: Readonly<Record<string, string | undefined>>) {
  return Object.entries(colours).filter(([id, colour]) => colour &&
    (id === navy || id === glow || /[./]\d+$/.test(id))) as [ColourToken, string][]
}

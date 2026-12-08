import { allowsUnqualifiedFoundationToken, canonicalFoundationToken, categories, foundationTokenNamespace, type Category } from './catalogue.ts'
import { canonicalColourToken, primitiveShadeParts, type ColourSettings, type ColourWorkingDraft, type SemanticBindings } from './colours.ts'
import { comparableColour } from './colour-import-mapping.ts'
import { dimensionKinds, type DimensionsDraft, type DimensionSettings } from './dimensions.ts'
import type { ElevationDraft, ElevationEntry } from './elevation.ts'
import type { WorkspaceDraft } from './first-time-setup.ts'
import type { ComponentVersion, Project, Version } from './project.ts'
import type { PropertyValue } from './foundations.ts'
import type { TypographyDesign, TypographySettings } from './typography.ts'
import type { Documentation } from './documentation.ts'
import type { IconSettings } from './icon-library.ts'
import type { SimpleFoundation } from './foundation-publication.ts'

export type TokenNameConflict = {
  category: Category | 'palettes'; token: string; names: string[]; locations: string[]
}
export type StoredTokenDrafts = {
  colourDraft?: ColourWorkingDraft; typographyDraft?: TypographyDesign; dimensionsDraft?: DimensionsDraft; elevationDraft?: ElevationDraft
  simpleFoundationDrafts?: Partial<Record<SimpleFoundation, {
    values?: Readonly<Record<string, string | number | undefined>>
    documentation?: Documentation; iconSettings?: IconSettings
  }>>
  componentDrafts?: Record<string, { name: string; version: ComponentVersion; earlierFilterTagDraft?: true }>
}

type Kind = TokenNameConflict['category']
type Rename = <T extends string>(kind: Kind, id: T) => T
type Dictionary<R> = Exclude<R, undefined>
type Compare<R> = (value: Dictionary<R>[keyof Dictionary<R>], id: string, rename: Rename) => unknown
type VisitRecord = <R extends object | undefined>(kind: Kind, values: R, location: string, compare?: Compare<R>) => R

function canonicalId(kind: Kind, id: string) {
  if (kind === 'colours' || kind === 'palettes') {
    const token = canonicalColourToken(id)
    return kind === 'colours' ? token : token.slice('colour.'.length)
  }
  return canonicalFoundationToken(kind, id)
}

function signature(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(signature).join(',') + ']'
  if (value && typeof value === 'object') return '{' + Object.entries(value).filter(([, field]) => field !== undefined)
    .sort(([a], [b]) => a.localeCompare(b)).map(([key, field]) => JSON.stringify(key) + ':' + signature(field)).join(',') + '}'
  return JSON.stringify(value) ?? 'undefined'
}

function mapValues<R extends object | undefined>(values: R, map: (value: Dictionary<R>[keyof Dictionary<R>], id: string) => unknown): R {
  return (values && Object.fromEntries(Object.entries(values).map(([id, value]) => [id, map(value, id)]))) as R
}

function mapJsonArray(value: string, rewrite: (fields: unknown[]) => unknown[]) {
  try {
    const fields: unknown = JSON.parse(value)
    if (Array.isArray(fields)) {
      const next = rewrite(fields)
      return next.some((field, index) => field !== fields[index]) ? JSON.stringify(next) : value
    }
  } catch { /* Older or unrecognised values are kept intact. */ }
  return value
}

function visitWorkspace<T extends WorkspaceDraft & StoredTokenDrafts>(workspace: T, record: VisitRecord, rename: Rename): T {
  const colour = <T extends string>(id: T) => rename('colours', id)
  const alias = (id: unknown) => typeof id === 'string' ? colour(id) : id
  const mapBinding = (binding: SemanticBindings[keyof SemanticBindings], key: Rename) => binding && {
    ...binding,
    ...(binding.light && { light: key('colours', binding.light) }),
    ...(binding.dark && { dark: key('colours', binding.dark) }),
    ...(binding.background && { background: key('colours', binding.background) }),
  }
  const bindings = (values: SemanticBindings | undefined, location: string) =>
    mapValues(record('colours', values, location, (binding, _id, key) => mapBinding(binding, key)), binding => mapBinding(binding, rename))
  const locks = (values: readonly `colour.${string}`[] | undefined) => values && [...new Set(values.map(colour))]
  const pairs = (values: readonly string[] | undefined) => values && [...new Set(values.map(value => mapJsonArray(value, fields => fields.map(alias))))]
  const colours = (values: Project['foundations']['colours'], mappings: SemanticBindings | undefined, location: string) =>
    record('colours', values, location, (value, id, key) => [
      value && comparableColour(value), mapBinding(mappings?.[id as `colour.${string}`], key),
    ])
  function colourSettings<S extends ColourSettings>(settings: S, location: string): S {
    return { ...settings, locks: locks(settings.locks)!, bindings: bindings(settings.bindings, location)!,
      methods: record('palettes', settings.methods, location), names: record('palettes', settings.names, location),
      ...(settings.excludedPairs && { excludedPairs: pairs(settings.excludedPairs) }) }
  }
  const typographySettings = (settings: TypographySettings | undefined, location: string) =>
    settings && { ...settings, styleSettings: record('typography', settings.styleSettings, location) }
  const iconSettings = (settings: IconSettings | undefined, location: string) =>
    settings && { ...settings, details: record('icons', settings.details, location) }
  function typography<S extends TypographyDesign>(design: S, location: string): S {
    return { ...design, styles: record('typography', design.styles, location, (value, id) => [value, design.settings.styleSettings[id]]),
      settings: typographySettings(design.settings, location)! }
  }
  function dimensions(settings: DimensionSettings, location: string): DimensionSettings {
    return { ...settings, mappings: { spacing: record('spacing', settings.mappings.spacing, location),
      sizes: record('sizes', settings.mappings.sizes, location), radii: record('radii', settings.mappings.radii, location) } }
  }
  function elevationEntry(entry: ElevationEntry, key: Rename) {
    return { ...entry, id: key('elevation', entry.id), darkSurface: key('colours', entry.darkSurface),
      layers: entry.layers.map(layer => ({ ...layer, colour: key('colours', layer.colour) })) }
  }
  function elevationEntries(entries: readonly ElevationEntry[] = [], location: string) {
    const byId = Object.fromEntries(entries.map(entry => [entry.id, entry]))
    const next = record('elevation', byId, location, (entry, _name, key) => {
      const { id: _id, ...design } = elevationEntry(entry, key)
      return design
    })
    return Object.values(next).map(entry => elevationEntry(entry, rename))
  }
  function bindingValue(value: PropertyValue | null, property: string, iconProperties: ReadonlySet<string>) {
    if (!value) return value
    if (value.kind !== 'text') return { ...value, token: rename(value.kind, value.token) }
    return iconProperties.has(property) ? { ...value, value: rename('icons', value.value) } : value
  }
  function version<V extends Version>(value: V): V {
    const iconProperties = new Set(['icon'])
    if (value.kind === 'component') for (const item of value.editor?.custom ?? []) {
      if (item.kind === 'icon') iconProperties.add(item.name)
    }
    const properties = mapValues(value.properties, (property, id) => bindingValue(property, id, iconProperties))
    if (value.kind === 'component') {
      const editor = value.editor
      return { ...value, properties, ...(editor && { editor: { ...editor,
        cells: mapValues(editor.cells, cell => mapValues(cell, (property, id) => bindingValue(property, id, iconProperties))),
        ...(editor.accepted && { accepted: mapValues(editor.accepted, acceptance => ({ ...acceptance,
          signature: mapJsonArray(acceptance.signature, fields => fields.map((field, index) => {
            if (index > 1 || !field || typeof field !== 'object' || !('kind' in field) || !('token' in field)) return field
            const property = field as PropertyValue
            if (property.kind === 'text') return field
            const token = rename(property.kind, property.token)
            return token === property.token ? field : { ...property, token }
          })),
        })) }),
      } }) }
    }
    return { ...value, properties, regions: value.regions.map(region => ({ ...region,
      base: { ...region.base, gap: rename('spacing', region.base.gap) },
      responsive: region.responsive.map(layout => ({ ...layout, gap: rename('spacing', layout.gap), from: rename('breakpoints', layout.from) })),
    })) }
  }
  function project(project: Project, location: string, mappings?: SemanticBindings, styles?: TypographySettings['styleSettings']): Project {
    const foundations = project.foundations
    return { ...project, foundations: {
      ...foundations, colours: colours(foundations.colours, mappings, location),
      ...(foundations.typography && { typography: record('typography', foundations.typography, location, (value, id) => [value, styles?.[id]]) }),
      ...(foundations.icons && { icons: record('icons', foundations.icons, location, (value, id) => [value, project.iconDetails?.[id]]) }),
      ...Object.fromEntries(categories.filter(kind => kind !== 'colours' && kind !== 'typography' && kind !== 'icons' && foundations[kind] !== undefined)
        .map(kind => [kind, record(kind, foundations[kind], location)])),
    }, versions: mapValues(project.versions, item => item && version(item)),
    ...(project.iconDetails && { iconDetails: record('icons', project.iconDetails, location) }) }
  }
  const working = 'Workspace'
  const saved = (area: string, at: string) => area + ' version ' + at
  return {
    ...workspace,
    project: project(workspace.project, working, workspace.semanticColourBindings, workspace.typographySettings?.styleSettings),
    ...(workspace.firstSystemVersion && { firstSystemVersion: { ...workspace.firstSystemVersion,
      project: project(workspace.firstSystemVersion.project, 'First system version') } }),
    ...(workspace.semanticColourBindings && { semanticColourBindings: bindings(workspace.semanticColourBindings, working) }),
    ...(workspace.colourLocks && { colourLocks: locks(workspace.colourLocks) }),
    ...(workspace.paletteNames && { paletteNames: record('palettes', workspace.paletteNames, working) }),
    ...(workspace.colourRampMethods && { colourRampMethods: record('palettes', workspace.colourRampMethods, working) }),
    ...(workspace.excludedContrastPairs && { excludedContrastPairs: pairs(workspace.excludedContrastPairs) }),
    ...(workspace.colourHistory && { colourHistory: workspace.colourHistory.map(item => {
      const location = saved('Colours', item.savedAt)
      return { ...item, colours: colours(item.colours, item.settings?.bindings, location),
        ...(item.settings && { settings: colourSettings(item.settings, location) }) }
    }) }),
    ...(workspace.colourDraft && { colourDraft: { ...colourSettings(workspace.colourDraft, 'Colours draft'),
      colours: colours(workspace.colourDraft.colours, workspace.colourDraft.bindings, 'Colours draft') } }),
    ...(workspace.typographySettings && { typographySettings: typographySettings(workspace.typographySettings, working) }),
    ...(workspace.typographyHistory && { typographyHistory: workspace.typographyHistory.map(item => typography(item, saved('Typography', item.savedAt))) }),
    ...(workspace.typographyDraft && { typographyDraft: typography(workspace.typographyDraft, 'Typography draft') }),
    ...(workspace.dimensionsSettings && { dimensionsSettings: dimensions(workspace.dimensionsSettings, working) }),
    ...(workspace.dimensionsHistory && { dimensionsHistory: workspace.dimensionsHistory.map(item => ({
      ...item, settings: dimensions(item.settings, saved('Dimensions', item.savedAt)),
    })) }),
    ...(workspace.dimensionsDraft && { dimensionsDraft: { ...workspace.dimensionsDraft,
      settings: dimensions(workspace.dimensionsDraft.settings, 'Dimensions draft'),
      baseline: Object.fromEntries(dimensionKinds.map(kind => [kind, record(kind, workspace.dimensionsDraft!.baseline[kind], 'Dimensions draft baseline')])),
    } }),
    ...(workspace.elevationHistory && { elevationHistory: workspace.elevationHistory.map(item => {
      const location = saved('Elevation', item.savedAt)
      return { ...item, entries: elevationEntries(item.entries, location), baseline: elevationEntries(item.baseline, location + ' baseline'),
        ...(item.values && { values: record('elevation', item.values, location) }) }
    }) }),
    ...(workspace.elevationDraft && { elevationDraft: { ...workspace.elevationDraft,
      entries: elevationEntries(workspace.elevationDraft.entries, 'Elevation draft'),
      baseline: elevationEntries(workspace.elevationDraft.baseline, 'Elevation draft baseline'),
    } }),
    ...(workspace.simpleFoundationHistory && { simpleFoundationHistory: {
      ...workspace.simpleFoundationHistory,
      ...(workspace.simpleFoundationHistory.icons && { icons: workspace.simpleFoundationHistory.icons.map(item => {
        const location = saved('Icons', item.savedAt)
        return { ...item, values: record('icons', item.values, location, (value, id) => [value, item.iconSettings?.details[id]]),
          ...(item.iconSettings && { iconSettings: iconSettings(item.iconSettings, location) }) }
      }) }),
      ...(workspace.simpleFoundationHistory.breakpoints && { breakpoints: workspace.simpleFoundationHistory.breakpoints.map(item => ({
        ...item, values: record('breakpoints', item.values, saved('Breakpoints', item.savedAt)),
      })) }),
    } }),
    ...(workspace.simpleFoundationDrafts && { simpleFoundationDrafts: mapValues(workspace.simpleFoundationDrafts, (item, kind) => item && ({
      ...item, ...(item.values && { values: record(kind as SimpleFoundation, item.values, kind + ' draft') }),
      ...(item.iconSettings && { iconSettings: iconSettings(item.iconSettings, kind + ' draft') }),
    })) }),
    ...(workspace.componentDrafts && { componentDrafts: mapValues(workspace.componentDrafts, item => ({ ...item, version: version(item.version) })) }),
  }
}

export function cleanWorkspaceTokenNames<T extends WorkspaceDraft & StoredTokenDrafts>(workspace: T): T {
  type Group = { kind: Kind; target: string; names: Set<string>; locations: Set<string>; checks: { location: string; conflicts: (rename: Rename) => boolean }[] }
  const groups = new Map<string, Group>()
  const keyFor = (kind: Kind, id: string) => kind + ':' + canonicalId(kind, id)
  const collect: VisitRecord = (kind, values, location, compare) => {
    const matches = new Map<Group, [string, unknown][]>()
    for (const [name, value] of Object.entries(values ?? {})) {
      if (value === undefined) continue
      const key = keyFor(kind, name)
      const group = groups.get(key) ?? { kind, target: canonicalId(kind, name), names: new Set(), locations: new Set(), checks: [] }
      groups.set(key, group)
      group.names.add(name)
      const entries = matches.get(group) ?? []
      entries.push([name, value])
      matches.set(group, entries)
    }
    for (const [group, entries] of matches) if (entries.length > 1) {
      group.checks.push({ location, conflicts: rename => new Set(entries.map(([id, value]) =>
        signature(compare ? compare(value as never, id, rename) : value))).size > 1 })
    }
    return values
  }
  const keep: Rename = (_kind, id) => id
  visitWorkspace(workspace, collect, keep)

  const targets = new Map<Group, string>()
  for (const group of groups.values()) {
    const native = [...group.names].filter(id => foundationTokenNamespace(id).kind !== group.kind).sort()
    targets.set(group, group.kind !== 'palettes' && allowsUnqualifiedFoundationToken(group.kind) && native.length ? native[0]! : group.target)
  }
  const frozenPalettes = new Set<string>()
  const paletteOf = (group: Group) => group.kind === 'colours' ? primitiveShadeParts(group.target)?.palette : undefined
  const rename: Rename = (kind, id) => {
    const group = groups.get(keyFor(kind, id))
    if (!group || !group.names.has(id) || group.locations.size) return id
    const palette = kind === 'palettes' ? group.target : paletteOf(group)
    return (palette && frozenPalettes.has(palette) ? id : targets.get(group) ?? id) as typeof id
  }
  let foundConflict: boolean
  do {
    foundConflict = false
    for (const group of groups.values()) for (const check of group.checks) {
      if (group.locations.has(check.location) || !check.conflicts(rename)) continue
      group.locations.add(check.location)
      const palette = group.kind === 'palettes' ? group.target : paletteOf(group)
      if (palette) frozenPalettes.add(palette)
      foundConflict = true
    }
  } while (foundConflict)

  const conflicts: TokenNameConflict[] = [...groups.values()].filter(group => group.locations.size > 0).map(group => ({
    category: group.kind, token: group.target, names: [...group.names].sort(), locations: [...group.locations].sort(),
  }))
  const hasRenames = [...groups.values()].some(group => [...group.names].some(id => rename(group.kind, id) !== id))
  if (!hasRenames && signature(workspace.tokenNameConflicts ?? []) === signature(conflicts)) return workspace
  const rewrite: VisitRecord = (kind, values) => {
    if (!values) return values
    const next = new Map<string, unknown>()
    for (const [id, value] of Object.entries(values)) {
      const name = rename(kind, id)
      if (!next.has(name) || name === id) next.set(name, value)
    }
    return Object.fromEntries(next) as typeof values
  }
  const next = { ...(hasRenames ? visitWorkspace(workspace, rewrite, rename) : workspace) }
  if (conflicts.length) next.tokenNameConflicts = conflicts
  else delete next.tokenNameConflicts
  return next
}

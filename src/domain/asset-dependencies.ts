import { categories, categoryNames, entityAreas, foundationTokenLabel, type Category } from './catalogue.ts'
import { componentCells, openComponent, selectedComponentVersion } from './component-editor.ts'
import { buttonBindingEnabled, isButtonContract } from './button-contract.ts'
import { dimensionKinds, type DimensionSettings } from './dimensions.ts'
import { brandLogo, logoPaints, type Branding } from './branding.ts'
import type { SemanticBindings } from './colours.ts'
import type { ElevationEntry } from './elevation.ts'
import type { WorkspaceDraft } from './first-time-setup.ts'
import { publishedFoundationState } from './foundation-publication.ts'
import type { Foundations } from './foundations.ts'
import type { Entity, Project, Version } from './project.ts'
import { typeFamily, type TypographyDesign } from './typography.ts'

export type FoundationAssetKind = Category | 'scale' | 'font' | 'branding'
export const foundationAssetKindLabel = (kind: FoundationAssetKind) =>
  kind === 'scale' ? 'Scale step' : kind === 'font' ? 'Font family' : kind === 'branding' ? 'Logo artwork' : categoryNames[kind]
type AssetId = { type: 'foundation'; kind: FoundationAssetKind; token: string } |
  { type: 'entity'; kind: Entity['kind']; entityId: string; versionId: string }
export type Asset = AssetId & { id: string; name: string; detail: string; exists: boolean }
export type AssetConnection = { asset: Asset; reasons: string[]; indirect?: boolean }
export type AssetGraph = {
  assets: Map<string, Asset>; uses: (id: string) => AssetConnection[]; usedBy: (id: string) => AssetConnection[]
}
export const foundationAssetId = (kind: FoundationAssetKind, token: string) => JSON.stringify(['foundation', kind, token])
export const entityAssetId = (entityId: string, versionId: string) => JSON.stringify(['entity', entityId, versionId])
export const draftDependencyId = (key: string) => 'draft:' + key
export function foundationEditorHref(kind: FoundationAssetKind, token: string) {
  const target = encodeURIComponent(token)
  switch (kind) {
    case 'colours': return `#foundations/colours/${target}`
    case 'typography': return `#foundations/typography/styles/${target}`
    case 'font': return '#foundations/typography/styles'
    case 'scale': return `#foundations/dimensions/scale/${target}`
    case 'spacing': return `#foundations/dimensions/spacing/${target}`
    case 'sizes': return `#foundations/dimensions/size/${target}`
    case 'radii': return `#foundations/dimensions/radius/${target}`
    case 'elevation': return `#foundations/elevation/levels/${target}`
    case 'icons': return `#foundations/icons/library/${target}`
    case 'branding': return '#foundations/branding'
    default: return '#foundations'
  }
}
export const entityDependencyHref = (kind: Entity['kind'], id: string, versionId?: string) =>
  `#${entityAreas[kind]}/${encodeURIComponent(id)}/dependencies${versionId ? '/' + encodeURIComponent(versionId) : ''}`

type WorkspaceAssets = {
  foundations?: Partial<Foundations>; publishedFoundations?: Foundations; colourBindings?: SemanticBindings; publishedColourBindings?: SemanticBindings;
  dimensions?: DimensionSettings | undefined; typography?: TypographyDesign | undefined;
  elevation?: readonly ElevationEntry[] | undefined; branding?: Branding | undefined;
  publishedBranding?: Branding | undefined
}
export type WorkingAssetVersion = { version: Version; id: string; name: string }
type EdgeMap = Map<string, Map<string, Set<string>>>

function versionDependencies(version: Version) {
  const foundation: { kind: FoundationAssetKind; token: string; reason: string }[] = []
  const entity: { entityId: string; versionId: string; kind: Entity['kind']; reason: string }[] = []
  const add = (kind: FoundationAssetKind, token: string, reason: string) => foundation.push({ kind, token, reason })
  function properties(candidate: Version) {
    const parts = candidate.kind === 'component' ? openComponent(candidate).parts : []
    const active = (key: string) => {
      if (candidate.kind === 'component' && isButtonContract(candidate)) return buttonBindingEnabled(candidate, key)
      const owners = parts.filter(part => part.properties.includes(key))
      return !owners.length || owners.some(part => part.status !== 'na')
    }
    for (const [name, value] of Object.entries(candidate.properties)) {
      if (!active(name)) continue
      if (value.kind !== 'text') add(value.kind, value.token, name)
    }
    if (candidate.kind !== 'component') return
    const { icon, showIcon } = candidate.properties
    if (icon?.kind === 'text' && icon.value && showIcon?.kind === 'text' && showIcon.value === 'true' &&
      active('icon')) add('icons', icon.value, 'Icon')
  }
  if (version.kind === 'component') {
    for (const cell of componentCells(openComponent(version))) properties(selectedComponentVersion(version, cell))
    if (version.structure.filterTag) entity.push({ ...version.structure.filterTag, reason: 'Filter tag' })
  } else {
    properties(version)
    for (const region of version.regions) {
      if (version.kind !== 'pattern' || !version.presentation) add('spacing', region.base.gap, region.id + ' gap')
      for (const rule of region.responsive) {
        add('breakpoints', rule.from, region.id + ' breakpoint')
        add('spacing', rule.gap, region.id + ' responsive gap')
      }
      for (const reference of region.items) entity.push({ ...reference, reason: region.id })
    }
  }
  return { foundation, entity }
}

export function assetDependencyGraph(project: Project, workspace: WorkspaceAssets = {}, drafts: readonly WorkingAssetVersion[] = []): AssetGraph {
  const assets = new Map<string, Asset>()
  const forward: EdgeMap = new Map(), inverse: EdgeMap = new Map()
  const values = { ...project.foundations, ...workspace.foundations }
  function foundation(kind: FoundationAssetKind, token: string, exists = false, name = foundationName(kind, token)) {
    const id = foundationAssetId(kind, token)
    if (!assets.has(id) || exists) assets.set(id, { type: 'foundation', id, kind, token, name, exists, detail: foundationAssetKindLabel(kind) })
    return id
  }
  function entity(kind: Entity['kind'], entityId: string, versionId: string, exists = false, detail: string = kind, name = project.entities[entityId]?.name ?? entityId) {
    const id = entityAssetId(entityId, versionId)
    if (!assets.has(id) || exists) assets.set(id, { type: 'entity', id, kind, entityId, versionId, name, exists, detail })
    return id
  }
  function connect(from: string, to: string, reason: string) {
    function include(index: EdgeMap, source: string, target: string) {
      const targets = index.get(source) ?? new Map<string, Set<string>>()
      const reasons = targets.get(target) ?? new Set<string>()
      reasons.add(reason)
      targets.set(target, reasons)
      index.set(source, targets)
    }
    if (from === to) return
    include(forward, from, to)
    include(inverse, to, from)
  }
  for (const kind of categories) for (const token of new Set([
    ...Object.keys(values[kind] ?? {}), ...Object.keys(workspace.publishedFoundations?.[kind] ?? {}),
  ])) foundation(kind, token, true)
  const colourSources = Object.entries(workspace.colourBindings ?? {})
  const publishedColours = Object.entries(workspace.publishedColourBindings ?? {}).filter(([token, mapping]) =>
    JSON.stringify(mapping) !== JSON.stringify(workspace.colourBindings?.[token as keyof SemanticBindings]))
  for (const [entries, prefix] of [[colourSources, ''], [publishedColours, 'Published ']] as const) {
    for (const [token, binding] of entries) {
      const from = foundation('colours', token, prefix === '')
      if (binding?.light) connect(from, foundation('colours', binding.light), prefix + 'Light mode')
      if (binding?.dark) connect(from, foundation('colours', binding.dark), prefix + 'Dark mode')
    }
  }
  if (workspace.dimensions) {
    for (const step of workspace.dimensions.steps) foundation('scale', step.id, true, step.name)
    for (const kind of dimensionKinds) for (const [token, step] of Object.entries(workspace.dimensions.mappings[kind])) {
      connect(foundation(kind, token, true), foundation('scale', step), 'Scale mapping')
    }
  }
  if (workspace.typography) {
    for (const family of workspace.typography.settings.families) foundation('font', family.name, true)
    for (const token of Object.keys(workspace.typography.styles)) {
      const family = typeFamily(workspace.typography, token)
      if (family) connect(foundation('typography', token, true), foundation('font', family.name, true), 'Font family')
    }
  }
  for (const entry of workspace.elevation ?? []) {
    const from = foundation('elevation', entry.id, true, entry.name)
    if (entry.darkSurface) connect(from, foundation('colours', entry.darkSurface), 'Dark surface')
    entry.layers.forEach((layer, index) => {
      if (!layer.hidden && layer.colour.startsWith('colour.')) connect(from, foundation('colours', layer.colour), `Shadow layer ${index + 1}`)
    })
  }
  for (const [branding, prefix] of [[workspace.branding, ''], [workspace.publishedBranding, 'Published ']] as const) {
    if (!branding || (prefix && branding === workspace.branding)) continue
    for (const slot of ['full', 'small'] as const) {
      if (slot === 'small' ? !branding.small : !brandLogo(branding, 'light') && !brandLogo(branding, 'dark')) continue
      const from = foundation('branding', slot, true)
      for (const hex of logoPaints(branding, slot).keys()) {
        const match = branding.matches?.[hex]
        if (match && match !== 'fixed') connect(from, foundation('colours', match.token), prefix + hex)
      }
    }
  }
  function includeVersion(version: Version, id: string, detail: string, name?: string) {
    const from = entity(version.kind, version.entityId, id, true, detail, name)
    const dependencies = versionDependencies(version)
    for (const { kind, token, reason } of dependencies.foundation) connect(from, foundation(kind, token), reason)
    for (const ref of dependencies.entity) connect(from, entity(ref.kind, ref.entityId, ref.versionId), ref.reason)
  }
  const configured = new Set<string>()
  for (const version of Object.values(project.versions)) if (version && project.entities[version.entityId]) {
    configured.add(version.entityId)
    includeVersion(version, version.id, `v${version.number}${'publishedAt' in version && version.publishedAt ? ' · Published' : ''}`)
  }
  for (const { version, id, name } of drafts) {
    configured.add(version.entityId)
    includeVersion(version, id, 'Working draft', name)
  }
  const figmaBySource = new Map(Object.values(project.entities).flatMap(entry => entry?.figmaDraft ? [[figmaKey(entry.figmaDraft.url), entry] as const] : []))
  for (const entry of Object.values(project.entities)) if (entry?.figmaDraft && !configured.has(entry.id)) {
    const from = entity(entry.kind, entry.id, 'figma', true, 'Figma draft')
    for (const ref of entry.figmaDraft.references ?? []) {
      const target = figmaBySource.get(figmaKey(ref.url))
      if (target) {
        const current = Object.values(project.versions).filter(item => item?.entityId === target.id)
          .sort((a, b) => b!.number.localeCompare(a!.number, 'en', { numeric: true }))[0]
        connect(from, entity(target.kind, target.id, current?.id ?? 'figma'), 'Figma source reference')
      }
    }
  }
  function rows(index: EdgeMap, id: string) {
    return Array.from(index.get(id) ?? [], ([recipient, reasons]) => ({ asset: assets.get(recipient)!, reasons: [...reasons].sort() }))
      .sort((a, b) => a.asset.name.localeCompare(b.asset.name) || a.asset.detail.localeCompare(b.asset.detail, 'en', { numeric: true }))
  }
  return { assets, uses: id => rows(forward, id), usedBy: id => rows(inverse, id) }
}

function foundationName(kind: FoundationAssetKind, token: string) {
  if (kind === 'branding') return token === 'full' ? 'Full logo' : 'Small logo / favicon'
  return kind === 'scale' || kind === 'font' ? token : foundationTokenLabel(kind, token)
}

function figmaKey(url: string) {
  try {
    const source = new URL(url)
    return source.pathname.split('/')[2] + ':' + source.searchParams.get('node-id')?.replace('-', ':')
  } catch { return url }
}

export function workspaceDependencyAssets(workspace: WorkspaceDraft): WorkspaceAssets {
  const release = publishedFoundationState(workspace)
  return { colourBindings: workspace.semanticColourBindings ?? {}, publishedFoundations: release.project.foundations,
    publishedColourBindings: release.bindings,
    dimensions: workspace.dimensionsSettings, typography: workspace.typographySettings
      ? { settings: workspace.typographySettings, styles: workspace.project.foundations.typography ?? {} } : undefined,
    elevation: workspace.elevationHistory?.[0]?.entries, branding: workspace.brandingHistory?.[0]?.branding,
    publishedBranding: release.branding?.branding }
}

export function transitiveAssetDependencies(graph: AssetGraph, root: string) {
  const seen = new Set([root])
  const dependencies: Asset[] = []
  for (const id of seen) for (const { asset } of graph.uses(id)) {
    if (seen.has(asset.id)) continue
    seen.add(asset.id)
    dependencies.push(asset)
  }
  return dependencies
}

export function dependencyConnections(graph: AssetGraph, root: string, direction: 'uses' | 'usedBy', includeIndirect: boolean): AssetConnection[] {
  const neighbours = graph[direction]
  const direct = neighbours(root)
  if (!includeIndirect) return direct

  const seen = new Set([root, ...direct.map(({ asset }) => asset.id)])
  const connections = [...direct]
  for (const { asset: via } of connections) {
    for (const { asset } of neighbours(via.id)) {
      if (seen.has(asset.id)) continue
      seen.add(asset.id)
      connections.push({ asset, reasons: [`Via ${via.name}`], indirect: true })
    }
  }
  return connections
}

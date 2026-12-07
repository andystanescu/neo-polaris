import { componentCellLabel, componentCells, componentStateBehaviour, openComponent, selectedComponentVersion } from './component-editor.ts'
import { buttonAccessibleName, buttonIconVisible, buttonLabel, isButtonContract } from './button-contract.ts'
import type { Kind, Project, Version } from './project.ts'

export const iconCategories = ['Actions', 'Navigation', 'Status', 'Arrows', 'Versioning', 'Devices', 'People'] as const
export type IconCategory = typeof iconCategories[number]
export type IconDetails = { category: IconCategory; tags: readonly string[]; decorative: boolean; label: string
  drawingStyle?: IconRules['fill'] | undefined; strokeOverride?: number | undefined
  capOverride?: IconRules['cap'] | undefined; joinOverride?: IconRules['join'] | undefined
  canvasOverride?: number | undefined; marginOverride?: number | undefined
  smallerOverride?: IconRules['smaller'] | undefined
  sizeOverrides?: Readonly<Record<number, number>> }
export type IconRules = {
  canvas: number; margin: number; stroke: number; cap: 'round' | 'butt' | 'square'; join: 'round' | 'miter' | 'bevel'
  fill: 'outline' | 'filled'; smaller: 'keep' | 'scale'
}
export type IconSettings = { rules: IconRules; details: Readonly<Record<string, IconDetails>> }
export const defaultIconRules: IconRules = { canvas: 24, margin: 2, stroke: 1.75, cap: 'round', join: 'round', fill: 'outline', smaller: 'keep' }
export const iconStrokeRange = { min: .25, max: 16, step: .25 }
export const iconCanvasRange = { min: 8, max: 128, step: 1 }
export const iconMaxMargin = (canvas: number) => Math.floor(canvas / 2) - 1
export const iconLineCaps = ['round', 'butt', 'square'] as const
export const iconLineJoins = ['round', 'miter', 'bevel'] as const
export const iconLineLabels = { round: 'Round', butt: 'Butt', square: 'Square', miter: 'Miter', bevel: 'Bevel' }
export const iconSizes = [12, 14, 16, 18, 20, 24]
export const iconColourRoles = ['default', 'secondary', 'brand', 'warning', 'danger']
export const iconNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

export function iconDrawingRules(rules: IconRules, details?: IconDetails): IconRules {
  const fill = details?.drawingStyle ?? rules.fill
  const stroke = details?.strokeOverride ?? rules.stroke
  const cap = details?.capOverride ?? rules.cap
  const join = details?.joinOverride ?? rules.join
  const canvas = details?.canvasOverride ?? rules.canvas
  const margin = Math.min(details?.marginOverride ?? rules.margin, iconMaxMargin(canvas))
  const smaller = details?.smallerOverride ?? rules.smaller
  return fill === rules.fill && stroke === rules.stroke && cap === rules.cap && join === rules.join &&
    canvas === rules.canvas && margin === rules.margin && smaller === rules.smaller
    ? rules : { ...rules, fill, stroke, cap, join, canvas, margin, smaller }
}

export function normaliseIconName(value: string) {
  const name = value.trim().replace(/\.svg$/i, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return /^\d/.test(name) ? 'icon-' + name : name
}

export function defaultIconDetails(name: string): IconDetails {
  const category = /arrow|chevron|caret|corner/.test(name) ? 'Arrows'
    : /git|branch|commit|history|version|restore/.test(name) ? 'Versioning'
    : /monitor|tablet|phone|device|laptop/.test(name) ? 'Devices'
    : /user|people|profile|person/.test(name) ? 'People'
    : /alert|warning|error|info|clock|bell|check-circle/.test(name) ? 'Status'
    : /home|layers|menu|compass|north|sliders|book|palette|chart|component/.test(name) ? 'Navigation' : 'Actions'
  return { category, tags: [], decorative: true, label: '' }
}

export function iconNameStatus(details?: IconDetails, visibleLabel?: string) {
  if (details?.decorative ?? true) return 'decorative'
  return visibleLabel?.trim() || details?.label.trim() ? 'named' : 'missing'
}

export type IconPlacement = { id: string; entity: string; name: string; kind: Kind; variant: string; size: number; colour: string
  nameStatus: ReturnType<typeof iconNameStatus>; state: string; scaled: boolean }

export function iconUsageByEntity(placements: readonly IconPlacement[]) {
  const entities = new Map<string, IconPlacement[]>()
  for (const placement of placements) {
    const group = entities.get(placement.entity)
    if (group) group.push(placement)
    else entities.set(placement.entity, [placement])
  }
  return entities
}

function latestVersions(project: Project) {
  const latest = new Map<string, Version>()
  for (const version of Object.values(project.versions)) {
    if (!version) continue
    const previous = latest.get(version.entityId)
    if (!previous || version.number.localeCompare(previous.number, 'en', { numeric: true }) > 0) latest.set(version.entityId, version)
  }
  return latest
}

function componentNodes(project: Project, version: Version, path = version.id): { version: Extract<Version, {kind: 'component'}>; path: string }[] {
  if (version.kind === 'component') return [{ version, path }]
  return version.regions.flatMap(region => region.items.flatMap((reference, index) => {
    const child = project.versions[reference.versionId]
    return child && child.entityId === reference.entityId && child.kind === reference.kind &&
      (child.kind === 'component' || (version.kind === 'layout' && child.kind === 'pattern'))
      ? componentNodes(project, child, path + '/' + region.id + '/' + index) : []
  }))
}

export function iconPlacements(project: Project, details: IconSettings['details'], rules = defaultIconRules) {
  const result = new Map<string, IconPlacement[]>()
  const latest = latestVersions(project)
  for (const entity of Object.values(project.entities)) {
    const owner = entity && latest.get(entity.id)
    if (!entity || !owner) continue
    for (const { version, path } of componentNodes(project, owner)) {
      const settings = openComponent(version)
      for (const cell of componentCells(settings)) {
        const current = selectedComponentVersion(version, cell)
        const button = isButtonContract(current)
        if (button ? !buttonIconVisible(current) : openComponent(current).parts.find(part => part.id === 'icon')?.status === 'na') continue
        const show = current.properties.showIcon, icon = current.properties.icon, size = current.properties.iconSize
        if (show?.kind !== 'text' || show.value !== 'true' || !icon || icon.kind !== 'text' || !icon.value) continue
        const name = icon.value
        const naturalSize = size?.kind === 'text' && Number.parseFloat(size.value) || 18
        const colour = current.properties.iconColour, label = current.properties[current.structure.content ?? '']
        const text = label?.kind === 'text' ? label.value : undefined
        const nameBinding = current.properties.accessibleName
        const nameValues = { [current.structure.content ?? 'label']: text,
          accessibleName: nameBinding?.kind === 'text' ? nameBinding.value : undefined }
        const placementName = button ? buttonLabel(current, nameValues).trim() || buttonAccessibleName(current, nameValues) : text
        const entries = result.get(name) ?? []
        const variant = componentCellLabel(cell)
        const metadata = Object.hasOwn(details, name) ? details[name] : undefined
        const override = metadata?.sizeOverrides?.[naturalSize]
        const renderedSize = override ?? naturalSize
        const drawingRules = iconDrawingRules(rules, metadata)
        entries.push({ id: path + '/' + variant, entity: entity.id, kind: entity.kind, name: entity.name, variant,
          state: componentStateBehaviour(settings, cell.state), size: renderedSize,
          colour: colour?.kind === 'colours' ? colour.token : colour?.kind === 'text' && colour.value ? colour.value : 'Inherited',
          nameStatus: iconNameStatus(metadata, placementName),
          scaled: drawingRules.smaller === 'scale' && renderedSize < drawingRules.canvas })
        result.set(name, entries)
      }
    }
  }
  return result
}

export function iconConsumers(project: Project, name: string) {
  const latest = latestVersions(project)
  const published = new Map<string, Extract<Version, {kind: 'component'}>>()
  for (const version of Object.values(project.versions)) {
    if (version?.kind !== 'component' || !version.publishedAt) continue
    if (version.publishedAt > (published.get(version.entityId)?.publishedAt ?? '')) published.set(version.entityId, version)
  }
  const usesIcon = ({ version }: ReturnType<typeof componentNodes>[number]) => {
    const settings = openComponent(version)
    return componentCells(settings).some(cell => {
      const current = selectedComponentVersion(version, cell)
      if (isButtonContract(current) ? !buttonIconVisible(current) : openComponent(current).parts.find(part => part.id === 'icon')?.status === 'na') return false
      const { icon, showIcon } = current.properties
      return icon?.kind === 'text' && icon.value === name && showIcon?.kind === 'text' && showIcon.value === 'true'
    })
  }
  return [...new Set([...latest.values(), ...published.values()].filter(version => componentNodes(project, version).some(usesIcon))
    .map(version => version.entityId))]
}

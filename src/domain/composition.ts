import { resolveProperty, resolveToken } from './foundations.ts'
import type { Foundations } from './foundations.ts'
import { resolveVersion } from './project.ts'
import type { Arrangement, ComponentVersion, LayoutVersion, PatternVersion, Project, Reference, Region, Version } from './project.ts'
import type { DarkElevationStyles } from './elevation.ts'
import { buttonAccessibleName, buttonBindingEnabled, buttonPartEnabled, buttonPresentation, isButtonContract,
  type ButtonFocus } from './button-contract.ts'
import { componentDarkElevation, firstComponentCell, openComponent, selectedComponentVersion } from './component-editor.ts'

type ResolvedArrangement = Omit<Arrangement, 'gap'> & { readonly gapPx: number }

type ResolvedProperties = Readonly<Partial<Record<string, string | number>>>

type ResolvedElement = {
  readonly element: ComponentVersion['structure']['element']
  readonly content?: string
  readonly accessibleName?: string
  readonly styles: ResolvedProperties
  readonly focus?: ButtonFocus
  readonly icon?: { src: string; position: 'Leading' | 'Trailing' | 'Both'; size: number; colour?: string; label?: string }
}

type ResolvedRegion = {
  readonly id: string
  readonly base: ResolvedArrangement
  readonly responsive: readonly (ResolvedArrangement & { readonly minWidthPx: number })[]
  readonly items: readonly ResolvedComposition[]
}

export type ResolvedComposition = { readonly properties: ResolvedProperties } & (
  | { readonly kind: 'component'; readonly version: ComponentVersion; readonly element: ResolvedElement }
  | { readonly kind: 'pattern'; readonly version: PatternVersion; readonly regions: readonly ResolvedRegion[] }
  | { readonly kind: 'layout'; readonly version: LayoutVersion; readonly regions: readonly ResolvedRegion[] }
)

function resolveArrangement(foundations: Foundations, arrangement: Arrangement): ResolvedArrangement {
  return {
    flow: arrangement.flow,
    alignment: arrangement.alignment,
    gapPx: resolveToken(foundations.spacing, arrangement.gap),
  }
}

export function resolveComposition(project: Project, root: Reference, darkElevation?: DarkElevationStyles): ResolvedComposition {
  return resolveTree(project, resolveVersion(project, root), darkElevation)
}

function regionAccepts(
  owner: PatternVersion | LayoutVersion,
  region: Region<'component' | 'pattern'>,
  child: Version,
): child is ComponentVersion | PatternVersion {
  return child.kind !== 'layout' &&
    (owner.kind === 'layout' || child.kind === 'component') &&
    region.accepts.kinds.includes(child.kind) &&
    region.accepts.purposes.includes(child.contract.purpose)
}

export function listRegionOptions(project: Project, owner: Reference<'pattern' | 'layout'>, regionId: string) {
  const version = resolveVersion(project, owner)
  const region = version.kind === 'component' ? undefined : version.regions.find(({ id }) => id === regionId)
  if (version.kind === 'component' || !region) throw new Error(`Unknown region "${owner.entityId}/${regionId}"`)

  return Object.values(project.versions).flatMap((candidate) => {
    if (!candidate || !regionAccepts(version, region, candidate)) return []
    const reference = { entityId: candidate.entityId, versionId: candidate.id, kind: candidate.kind }
    resolveVersion(project, reference)
    return [reference]
  })
}

function resolveElement(version: ComponentVersion, properties: ResolvedProperties, project: Project, darkElevation?: DarkElevationStyles): ResolvedElement {
  const { element, content, styles } = version.structure
  const button = isButtonContract(version)
  const resolvedStyles = Object.fromEntries(Object.entries(styles).filter(([, property]) =>
    !button || buttonBindingEnabled(version, property)).map(([style, property]) => {
    const value = Object.hasOwn(properties, property) ? properties[property] : undefined
    if (value === undefined) throw new Error(`Unknown style property "${version.entityId}/${property}"`)
    return [style, value]
  }))
  const surface = componentDarkElevation(version, darkElevation)?.backgroundColor
  if (surface) resolvedStyles.backgroundColor = surface
  if (!button && content === undefined) return { element, styles: resolvedStyles }
  const contentKey = button && !buttonPartEnabled(version, 'label') ? undefined : content
  const text = contentKey === undefined ? undefined : properties[contentKey]
  if (contentKey !== undefined && (typeof text !== 'string' || version.properties[contentKey]?.kind !== 'text')) {
    throw new Error(`Invalid content property "${version.entityId}/${contentKey}"`)
  }
  const presentation = button ? buttonPresentation(version, properties, project.foundations, resolvedStyles) : undefined
  const iconToken = properties.icon
  const icon = (presentation?.showIcon ?? properties.showIcon === 'true') && typeof iconToken === 'string' && project.foundations.icons?.[iconToken]
  const details = typeof iconToken === 'string' ? project.iconDetails?.[iconToken] : undefined
  const originalSize = Number.parseFloat(String(properties.iconSize ?? '18')) || 18
  const position = version.editor?.iconPosition ?? 'Leading'
  const accessibleName = button ? buttonAccessibleName(version, properties) : ''
  return { element, ...(typeof text === 'string' ? { content: text } : {}), styles: presentation?.styles ?? resolvedStyles,
    ...(accessibleName ? { accessibleName } : {}),
    ...(presentation?.focus ? { focus: presentation.focus } : {}),
    ...(icon && version.editor?.parts.find(part => part.id === 'icon')?.status !== 'na' ? {
      icon: { src: 'data:image/svg+xml,' + encodeURIComponent(icon), position: button && position === 'Both' ? 'Leading' : position,
        size: details?.sizeOverrides?.[originalSize] ?? originalSize,
        ...(details && !details.decorative && details.label ? { label: details.label } : {}),
        ...(typeof properties.iconColour === 'string' ? { colour: properties.iconColour } : {}) },
    } : {}) }
}

function resolveTree(project: Project, version: Version, darkElevation?: DarkElevationStyles): ResolvedComposition {
  const { foundations } = project
  const current = version.kind === 'component' && version.editor
    ? selectedComponentVersion(version, firstComponentCell(openComponent(version))) : version
  const properties = Object.fromEntries(Object.entries(current.properties).filter(([key]) =>
    current.kind !== 'component' || !isButtonContract(current) || buttonBindingEnabled(current, key)).map(([name, value]) =>
    [name, value.kind === 'elevation' && darkElevation && Object.hasOwn(darkElevation, value.token)
      ? darkElevation[value.token]!.boxShadow : resolveProperty(foundations, value)],
  ))

  if (version.kind === 'component') {
    return { kind: 'component', version, properties, element: resolveElement(current.kind === 'component' ? current : version,
      properties, project, darkElevation) }
  }

  const regions = version.regions.flatMap((region): ResolvedRegion[] => {
    const { id, items, accepts } = region
    const location = `${version.entityId}/${id}`
    if (items.length < accepts.minItems || items.length > accepts.maxItems) {
      throw new Error(`Region "${location}" requires ${accepts.minItems}–${accepts.maxItems} items`)
    }
    if (items.length === 0) return []

    const resolvedItems = items.map((reference) => {
      const child = resolveVersion(project, reference)
      if (!regionAccepts(version, region, child)) {
        throw new Error(`Region "${location}" cannot contain ${child.contract.purpose} ${child.kind} "${child.entityId}"`)
      }
      return resolveTree(project, child, darkElevation)
    })

    return [{
      id,
      items: resolvedItems,
      base: resolveArrangement(foundations, region.base),
      responsive: region.responsive.map((rule) => ({
        ...resolveArrangement(foundations, rule),
        minWidthPx: resolveToken(foundations.breakpoints, rule.from),
      })).sort((first, second) => first.minWidthPx - second.minWidthPx),
    }]
  })

  if (version.kind === 'pattern') return { kind: 'pattern', version, properties, regions }
  return { kind: 'layout', version, properties, regions }
}

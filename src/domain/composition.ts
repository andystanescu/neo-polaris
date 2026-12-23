import { designStyleValue, resolveProperty, resolveToken } from './foundations.ts'
import { segmentTypography } from './segmented-pattern.ts'
import { filterPresentation, resolveFilterValues, tagBehaviour, type FilterPresentation } from './filter-tag-design.ts'
import { textInputPresentation, type TextInputPresentation } from './text-input-design.ts'
import type { Foundations } from './foundations.ts'
import { resolveVersion } from './project.ts'
import type { Arrangement, ComponentVersion, LayoutVersion, PatternVersion, Project, Reference, Region, Version } from './project.ts'
import type { DarkElevationStyles } from './elevation.ts'
import { buttonAccessibleName, buttonBindingEnabled, buttonPartEnabled, buttonPresentation, isButtonContract,
  type ButtonFocus } from './button-contract.ts'
import { componentDarkElevation, firstComponentCell, openComponent, selectedComponentVersion, type ComponentCell } from './component-editor.ts'

type ResolvedArrangement = Omit<Arrangement, 'gap'> & { readonly gapPx: number }

type ResolvedProperties = Readonly<Partial<Record<string, string | number>>>

type ResolvedElement = {
  readonly element: ComponentVersion['structure']['element']
  readonly content?: string
  readonly accessibleName?: string
  readonly styles: ResolvedProperties
  readonly focus?: ButtonFocus
  readonly segment?: true
  readonly segmentSelected?: boolean
  readonly filter?: FilterPresentation
  readonly textInput?: TextInputPresentation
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
  | { readonly kind: 'pattern'; readonly version: PatternVersion; readonly regions: readonly ResolvedRegion[];
    readonly segmented?: SegmentedPresentation; readonly filter?: FilterPresentation }
  | { readonly kind: 'layout'; readonly version: LayoutVersion; readonly regions: readonly ResolvedRegion[] }
)

export type SegmentedPresentation = {
  label: string
  track: ResolvedProperties
  options: readonly { label: string; value: string; style: ResolvedProperties }[]
}

function resolveArrangement(foundations: Foundations, arrangement: Arrangement): ResolvedArrangement {
  return {
    flow: arrangement.flow,
    alignment: arrangement.alignment,
    gapPx: resolveToken(foundations.spacing, arrangement.gap),
  }
}

export function resolveComposition(project: Project, root: Reference, darkElevation?: DarkElevationStyles, cell?: ComponentCell): ResolvedComposition {
  return resolveTree(project, resolveVersion(project, root), darkElevation, cell)
}

function regionAccepts(
  owner: PatternVersion | LayoutVersion,
  region: Region<'component' | 'pattern'>,
  child: Version,
): child is ComponentVersion | PatternVersion {
  return child.kind !== 'layout' &&
    (owner.kind !== 'pattern' || owner.presentation !== 'filter-tag-group' ||
      (child.kind === 'component' && tagBehaviour(child) === 'filter')) &&
    (owner.kind !== 'pattern' || owner.presentation !== 'segmented-control' ||
      (child.kind === 'component' && child.structure.presentation === 'segment')) &&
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
  if (version.structure.presentation === 'text-input') {
    return { element, styles: {}, textInput: textInputPresentation(version, project.foundations, properties) }
  }
  if (version.structure.presentation === 'filter-tag' || version.structure.presentation === 'filter-tag-group') {
    return { element, styles: {}, filter: resolveFilterPresentation(version, project, properties) }
  }
  const button = isButtonContract(version)
  const resolvedStyles = Object.fromEntries(Object.entries(styles).filter(([, property]) =>
    !button || buttonBindingEnabled(version, property)).map(([style, property]) => {
    const value = Object.hasOwn(properties, property) ? properties[property] : undefined
    if (value === undefined) throw new Error(`Unknown style property "${version.entityId}/${property}"`)
    return [style, designStyleValue(value)]
  }))
  const surface = componentDarkElevation(version, darkElevation)?.backgroundColor
  if (surface) resolvedStyles.backgroundColor = surface
  if (version.structure.presentation === 'segment') {
    return { element, segment: true, segmentSelected: properties.selected === 'true', content: String(properties[content ?? 'label'] ?? ''),
      styles: segmentStyles(version, project.foundations, properties, resolvedStyles) }
  }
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

export function resolveFilterPresentation(version: ComponentVersion, project: Project, properties: ResolvedProperties = resolveFilterValues(version, project.foundations)) {
  const reference = version.structure.filterTag
  const tag = reference ? resolveVersion(project, reference) : undefined
  if (tag && (tag.kind !== 'component' || tagBehaviour(tag) !== 'filter')) throw new Error('Filter Tag Group requires a Tag version with Filter behaviour.')
  const selectedTag = tag?.kind === 'component' ? selectedComponentVersion(tag, firstComponentCell(openComponent(tag))) : undefined
  return filterPresentation(version, project.foundations, properties, selectedTag ? filterPresentation(selectedTag, project.foundations,
    resolveFilterValues(selectedTag, project.foundations)) : undefined)
}

export function segmentStyles(version: ComponentVersion, foundations: Foundations, properties: ResolvedProperties, styles: ResolvedProperties) {
  const typography = version.properties.typeStyle
  return {
    ...segmentTypography(typography?.kind === 'typography' ? foundations.typography?.[typography.token] : undefined),
    ...styles, color: undefined, '--polaris-segment-rest-text': styles.color,
    '--polaris-segment-fill': properties.selectedFill, '--polaris-segment-text': properties.selectedColour,
    '--polaris-segment-border': properties.border, '--polaris-segment-focus': properties.focus, '--polaris-segment-shadow': properties.shadow,
    '--polaris-segment-hover-fill': properties.hoverFill, '--polaris-segment-hover-border': properties.hoverBorder,
  }
}

function resolveTree(project: Project, version: Version, darkElevation?: DarkElevationStyles, cell?: ComponentCell): ResolvedComposition {
  const { foundations } = project
  const current = version.kind === 'component' && version.editor
    ? selectedComponentVersion(version, cell ?? firstComponentCell(openComponent(version))) : version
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
      base: version.kind === 'pattern' && version.presentation === 'segmented-control'
        ? { flow: 'row', alignment: 'center', gapPx: 2 } : version.kind === 'pattern' && version.presentation === 'filter-tag-group'
          ? { flow: 'row', alignment: 'start', gapPx: Number.parseFloat(String(properties.tagGap ?? 8)) } : resolveArrangement(foundations, region.base),
      responsive: region.responsive.map((rule) => ({
        ...resolveArrangement(foundations, rule),
        minWidthPx: resolveToken(foundations.breakpoints, rule.from),
      })).sort((first, second) => first.minWidthPx - second.minWidthPx),
    }]
  })

  if (version.kind === 'pattern') {
    if (version.presentation === 'filter-tag-group') {
      const child = regions[0]?.items[0]
      return { kind: 'pattern', version, properties, regions,
        filter: filterPresentation(version, foundations, properties, child?.kind === 'component' ? child.element.filter : undefined) }
    }
    const segmented = version.presentation === 'segmented-control' ? {
      label: String(properties.label || 'Options'),
      track: { backgroundColor: properties.fill, borderRadius: properties.radius },
      options: regions.flatMap(region => region.items).flatMap((item, index) => item.kind === 'component' && item.element.segment ? [{
        label: String(properties[index === 0 ? 'optionOne' : 'optionTwo'] ?? item.element.content),
        value: String(index), style: item.element.styles,
      }] : []),
    } : undefined
    return { kind: 'pattern', version, properties, regions, ...(segmented ? { segmented } : {}) }
  }
  return { kind: 'layout', version, properties, regions }
}

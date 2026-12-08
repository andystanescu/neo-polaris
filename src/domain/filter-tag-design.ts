import type { ComponentVersion, PatternVersion, Project, Reference } from './project.ts'
import type { Foundations, PropertyValue, TypographyToken } from './foundations.ts'
import { resolveProperty } from './foundations.ts'
import { publishedBinding, publishedDimension, textBinding as text } from './published-bindings.ts'

export const figmaFilterTagId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-496-150'
export const figmaFilterTagGroupId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-497-147'
export const filterTagStates = ['Default', 'Hover', 'Focus', 'Pressed', 'Disabled'] as const
export const filterTagVariants = ['Unselected', 'Selected', 'More'] as const
export const filterTagSizes = ['Medium', 'Large'] as const
export const filterGroupLayouts = ['Wrapped', 'Collapsed'] as const

export function tagBehaviour(version: ComponentVersion): 'label' | 'filter' {
  return version.structure.presentation === 'filter-tag' ? version.structure.tagBehaviour ?? 'filter' : 'label'
}
export const filterTopics = [
  ['Accessibility', 6], ['WCAG', 4], ['Design Systems', 9], ['UX Design', 5], ['Design Governance', 7],
  ['Product Design', 3], ['AI-Assisted Design', 4], ['Design Leadership', 2], ['Design Operations', 5],
  ['Product Strategy', 3], ['Systems Thinking', 2], ['Research & Evidence', 2],
] as const

const colours = {
  surface: ['bg/surface', '#ffffff'], inverseFill: ['bg/inverse', '#14213a'], pressedFill: ['bg/pressed', '#ebe4d8'],
  disabledFill: ['bg/disabled', '#ebe4d8'], ink: ['text/secondary', '#5b6880'], primaryInk: ['text/primary', '#14213a'],
  inverseInk: ['text/inverse', '#fbf8f3'], brandInk: ['text/brand', '#c2410c'], disabledInk: ['text/disabled', '#8e8473'],
  border: ['border/default', '#dcd3c4'], brandBorder: ['border/brand', '#ea580c'], strongBorder: ['border/strong', '#45526b'],
  focus: ['border/focus', '#2b8ca3'],
} as const

function sharedBindings(published: Foundations) {
  const result: Record<string, PropertyValue> = Object.fromEntries(Object.entries(colours).map(([key, [path, fallback]]) =>
    [key, publishedBinding(published, 'colours', [path]) ?? text(fallback)]))
  for (const [key, path] of [['labelType', 'label/medium'], ['countType', 'label/small'], ['bodyType', 'body/small']] as const) {
    const binding = publishedBinding(published, 'typography', [path])
    if (binding) result[key] = binding
  }
  return result
}

export function makeFilterDesignVersion(entityId: string, label: string, published: Foundations, group: boolean): ComponentVersion {
  const tagDimensions = {
    height: publishedDimension(published, 'sizes', ['control/s', 'control/small'], 36),
    padding: publishedDimension(published, 'spacing', ['md', 'medium'], 12),
  }
  const variants: readonly string[] = group ? filterGroupLayouts : filterTagVariants
  const sizes: readonly string[] = group ? ['Default'] : filterTagSizes
  const states: readonly string[] = group ? ['Default'] : filterTagStates
  const cells = Object.fromEntries(variants.flatMap(variant => sizes.flatMap(size => states.flatMap((state): [string, Record<string, PropertyValue>][] => {
    const key = JSON.stringify([variant, size, state])
    if (variant === variants[0] && size === sizes[0] && state === states[0]) return []
    if (group) return [[key, { layout: text(variant.toLowerCase()) }] as const]
    return [[key, { selected: text(String(variant === 'Selected')), kind: text(variant === 'More' ? 'more' : 'tag'),
      ...(size === 'Large' ? { height: publishedDimension(published, 'sizes', ['control/m', 'control/medium'], 44),
        padding: publishedDimension(published, 'spacing', ['lg', 'large'], 16) } : tagDimensions) }] as const]
  }))))
  return {
    id: '', entityId, kind: 'component', number: '1.0',
    contract: { purpose: 'selection', intendedUse: group ? 'Group related filters and announce the number of matching results.' : 'Toggle a filter or reveal additional filters.',
      behaviour: group ? ['Combine selected topics using OR. Select All to clear topic filters.'] : ['Expose selection through aria-pressed. Use More to reveal hidden tags.'],
      accessibility: group ? ['Label the group. Announce result changes in a polite live region.'] : ['Use a button with a visible focus indicator.'] },
    properties: { ...sharedBindings(published), ...tagDimensions, label: text(label), selected: text('false'), kind: text('tag'),
      count: text('12'), showCount: text('true'), moreLabel: text('12 more'), layout: text('wrapped'),
      radius: publishedDimension(published, 'radii', ['md', 'medium'], 10),
      innerGap: publishedDimension(published, 'spacing', ['xs', 'extra-small'], 4),
      tagGap: publishedDimension(published, 'spacing', ['sm', 'small'], 8),
      headerGap: publishedDimension(published, 'spacing', ['md', 'medium'], 12),
    },
    structure: { element: 'span', content: 'label', presentation: group ? 'filter-tag-group' : 'filter-tag',
      styles: group ? {} : { minHeight: 'height', paddingInline: 'padding', borderRadius: 'radius', gap: 'innerGap' } },
    ...(!group ? { editor: { type: 'Tag', variants, sizes, states, cells,
      custom: [{ name: 'showCount', kind: 'boolean' }],
      parts: [
        { id: 'label', label: 'Label and count', required: true, properties: ['label', 'moreLabel', 'count', 'showCount', 'labelType', 'countType'] },
        { id: 'container', label: 'Fill and size', properties: ['surface', 'inverseFill', 'pressedFill', 'disabledFill', 'height', 'padding', 'radius', 'innerGap'] },
        { id: 'ink', label: 'Text colours', properties: ['ink', 'primaryInk', 'inverseInk', 'brandInk', 'disabledInk'] },
        { id: 'outline', label: 'Outline', properties: ['border', 'brandBorder', 'strongBorder'] },
        { id: 'focus', label: 'Focus indicator', properties: ['focus'] },
      ] } } : {}),
  }
}

export function moveFilterTagGroupToPatterns(project: Project): Project {
  const entity = project.entities[figmaFilterTagGroupId]
  if (entity?.kind !== 'component') return project
  const archived = { ...project.versions }
  for (const [key, version] of Object.entries(archived)) {
    if (version?.entityId !== entity.id || version.kind !== 'component') continue
    archived[key] = toFilterPattern(version, version.structure.filterTag)
  }
  return { ...project, entities: { ...project.entities, [entity.id]: { ...entity, kind: 'pattern' } }, versions: archived }
}

export function toFilterPattern(version: ComponentVersion, tag?: Reference<'component'>): PatternVersion {
  return { ...version, kind: 'pattern', presentation: 'filter-tag-group', regions: [{ id: 'Filter Tag',
    accepts: { kinds: ['component'], purposes: ['selection'], minItems: 0, maxItems: 1 },
    base: { flow: 'row', alignment: 'start', gap: 'spacing.sm' }, responsive: [], items: tag ? [tag] : [] }] }
}

export function configureFilterTagLibrary(project: Project, published: Foundations, savedAt: string) {
  const tag = project.entities[figmaFilterTagId]
  const group = project.entities[figmaFilterTagGroupId]
  if (tag?.kind !== 'component' || group?.kind !== 'pattern') return
  const records = Object.values(project.versions)
  const currentTag = records.find((entry): entry is ComponentVersion =>
    entry?.entityId === tag.id && entry.kind === 'component' && tagBehaviour(entry) === 'filter')
  const currentGroup = records.find((entry): entry is PatternVersion =>
    entry?.entityId === group.id && entry.kind === 'pattern' && entry.presentation === 'filter-tag-group')
  if (currentTag && currentGroup) return
  const build = (id: string, label: string, group: boolean) => {
    const number = `${1 + Math.max(0, ...records.filter(entry => entry?.entityId === id).map(entry => Number.parseInt(entry!.number, 10) || 0))}.0`
    return { ...makeFilterDesignVersion(id, label, published, group), id: `${id}-polaris-${number}`, number, savedAt }
  }
  const tagVersion = currentTag ?? build(tag.id, 'Accessibility', false)
  const newGroup = build(group.id, 'Filter by topic', true)
  const groupVersion = currentGroup ?? toFilterPattern(newGroup, { kind: 'component', entityId: tag.id, versionId: tagVersion.id })
  return { ...project, versions: { ...project.versions, [tagVersion.id]: tagVersion, [groupVersion.id]: groupVersion } }
}

type Style = Record<string, string | number>
type Values = Readonly<Partial<Style>>

const pixels = (value: string | number | undefined) => typeof value === 'number' ? `${value}px` : value
function typographyStyle(token: TypographyToken | undefined, fallback: Style): Style {
  if (!token) return fallback
  const { lineHeightUnit, lineHeight, ...metrics } = token
  return { ...fallback, ...metrics, ...(lineHeight === undefined ? {} : { lineHeight: lineHeightUnit === 'px' ? `${lineHeight}px` : lineHeight }) }
}

export function filterPresentation(version: ComponentVersion | PatternVersion, foundations: Foundations, values: Values, tag?: FilterPresentation): FilterPresentation {
  function typography(key: string, fallback: Style) {
    const binding = version.properties[key]
    return typographyStyle(binding?.kind === 'typography' ? foundations.typography?.[binding.token] : undefined, fallback)
  }
  const labelStyle = typography('labelType', { fontSize: 14, fontWeight: 600, lineHeight: '20px' })
  const countStyle = typography('countType', { fontSize: 12, fontWeight: 500, lineHeight: '16px', letterSpacing: '.2px' })
  const style = { ...labelStyle }
  for (const key of Object.keys(colours)) {
    const value = values[key]
    if (value !== undefined) style[`--filter-${key}`] = value
  }
  for (const key of ['height', 'padding', 'radius', 'innerGap', 'tagGap', 'headerGap']) {
    const value = pixels(values[key])
    if (value !== undefined) style[`--filter-${key}`] = value
  }
  const count = values.count === '' ? undefined : Number(values.count)
  const sizeStyle = (large: boolean): Style => ({
    '--filter-height': pixels(resolveProperty(foundations, publishedDimension(foundations, 'sizes', large ? ['control/m', 'control/medium'] : ['control/s', 'control/small'], large ? 44 : 36)))!,
    '--filter-padding': pixels(resolveProperty(foundations, publishedDimension(foundations, 'spacing', large ? ['lg', 'large'] : ['md', 'medium'], large ? 16 : 12)))!,
  })
  return { group: version.kind === 'pattern' || version.structure.presentation === 'filter-tag-group', label: String(values.label ?? ''), style, countStyle,
    resultStyle: typography('bodyType', { fontSize: 12, fontWeight: 400, lineHeight: '16px' }),
    ...(values.showCount === 'true' && count !== undefined && Number.isFinite(count) ? { count } : {}),
    moreLabel: String(values.moreLabel ?? 'More'), selected: values.selected === 'true', more: values.kind === 'more',
    collapsed: values.layout === 'collapsed', medium: sizeStyle(false), large: sizeStyle(true), ...(tag ? { tag } : {}),
    ...(version.kind === 'component' && version.structure.presentation === 'filter-tag' && tagBehaviour(version) === 'label' ? { staticLabel: true } : {}) }
}

export function resolveFilterValues(version: ComponentVersion, foundations: Foundations) {
  return Object.fromEntries(Object.entries(version.properties).map(([name, value]) => [name, resolveProperty(foundations, value)]))
}

export type FilterPresentation = {
  group: boolean; label: string; style: Style; countStyle: Style; resultStyle: Style; count?: number
  moreLabel: string; selected: boolean; more: boolean; collapsed: boolean; tag?: FilterPresentation
  medium: Style; large: Style
  staticLabel?: true
}

export const filterDemoTopics = filterTopics.map(([label, count], index) => ({ id: String(index), label, count,
  articles: Array.from({ length: count }, (_, offset) => (index * 4 + offset) % 34) }))

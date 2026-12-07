import type { Foundations, PropertyValue, TypographyToken } from './foundations.ts'
import type { ComponentVersion, PatternVersion, Project, Reference } from './project.ts'
import { publishedBinding as findToken, publishedDimension as dimensionBinding, textBinding as text } from './published-bindings.ts'

export const figmaSegmentId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-240-47'
export const figmaSegmentedControlId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-240-101'
export const segmentStates = ['Default', 'Hover', 'Focus'] as const


export function prepareSegmentedPattern(project: Project, published: Foundations, savedAt: string) {
  const segment = project.entities[figmaSegmentId]
  const pattern = project.entities[figmaSegmentedControlId]
  if (segment?.kind !== 'component' || pattern?.kind !== 'pattern') return
  const versions = { ...project.versions }
  const existingSegment = Object.values(versions).find((entry): entry is ComponentVersion =>
    entry?.entityId === segment.id && entry.kind === 'component' && entry.editor?.type === 'Segment')
  const existingPattern = Object.values(versions).some(entry => entry?.entityId === pattern.id && entry.kind === 'pattern' && entry.presentation === 'segmented-control')
  if (existingSegment && existingPattern) return
  const nextNumber = (id: string) => {
    const numbers = Object.values(versions).filter(entry => entry?.entityId === id).map(entry => Number.parseInt(entry!.number, 10) || 0)
    return `${Math.max(0, ...numbers) + 1}.0`
  }
  const [number, controlNumber] = [nextNumber(segment.id), nextNumber(pattern.id)]
  const component = existingSegment ?? { ...makeSegmentVersion(segment.id, 'Provided', published), id: `${segment.id}-polaris-${number}`, number, savedAt }
  const ref: Reference<'component'> = { kind: 'component', entityId: segment.id, versionId: component.id }
  const control: PatternVersion = {
    id: `${pattern.id}-polaris-${controlNumber}`, entityId: pattern.id, number: controlNumber, kind: 'pattern', presentation: 'segmented-control',
    contract: { purpose: 'selection', intendedUse: 'Choose one option from a short set.',
      behaviour: ['Only one option is selected at a time.'], accessibility: ['Arrow keys move and select. Tab leaves the radio group.'] },
    properties: { label: text('Availability'), optionOne: text('Provided'), optionTwo: text('N/A'),
      fill: findToken(published, 'colours', ['bg/subtle', 'background/subtle']) ?? text('#f5f0e8'),
      radius: dimensionBinding(published, 'radii', ['md', 'medium'], 10) },
    regions: [{ id: 'Options', accepts: { kinds: ['component'], purposes: ['selection'], minItems: 2, maxItems: 2 },
      base: { flow: 'row', alignment: 'center', gap: 'spacing.segment-track' }, responsive: [], items: [ref, ref] }],
  }
  versions[component.id] = component
  versions[control.id] = control
  return { ...project, versions }
}

export function makeSegmentVersion(entityId: string, label: string, published: Foundations): ComponentVersion {
  const labelStyle = findToken(published, 'typography', ['label/small', 'label/sm'])
  const bind = (kind: Exclude<PropertyValue['kind'], 'text'>, paths: readonly string[], fallback: string) =>
    findToken(published, kind, paths) ?? text(fallback)
  return {
    id: '', entityId, number: '1.0', kind: 'component',
    contract: { purpose: 'selection', intendedUse: 'Represent one option in a segmented control.',
      behaviour: ['A segment can be selected or unselected. The parent control manages selection.'],
      accessibility: ['Give each segment a visible label. Use native radio semantics inside a labelled group.'] },
    properties: {
      label: text(label), selected: text('false'),
      colour: bind('colours', ['text/secondary', 'fg/secondary'], '#5b6880'),
      selectedColour: bind('colours', ['text/primary', 'fg/primary'], '#14213a'),
      selectedFill: bind('colours', ['bg/surface', 'background/surface'], '#ffffff'),
      border: bind('colours', ['border/subtle', 'outline/subtle'], '#ebe4d8'),
      hoverBorder: bind('colours', ['border/default', 'outline/default'], '#dcd3c4'),
      hoverFill: bind('colours', ['bg/hover', 'background/hover'], '#f5f0e8'),
      focus: bind('colours', ['border/focus', 'focus/ring', 'outline/focus'], '#2b8ca3'),
      radius: dimensionBinding(published, 'radii', ['sm', 'small'], 6),
      paddingInline: dimensionBinding(published, 'spacing', ['sm', 'small'], 8),
      paddingBlock: dimensionBinding(published, 'spacing', ['xs', 'extra-small'], 4),
      shadow: bind('elevation', ['1/card', 'card'], '0 1px 2px #0b14240f, 0 2px 6px #0b14240a'),
      ...(labelStyle ? { typeStyle: labelStyle } : {}),
    },
    structure: { element: 'span', content: 'label', presentation: 'segment',
      styles: { color: 'colour', paddingInline: 'paddingInline', paddingBlock: 'paddingBlock', borderRadius: 'radius' } },
    editor: { type: 'Segment', variants: ['Unselected', 'Selected'], sizes: ['Default'], states: segmentStates,
      cells: Object.fromEntries(segmentStates.map(state => [JSON.stringify(['Selected', 'Default', state]), { selected: text('true') }])),
      parts: [
        { id: 'container', label: 'Container', properties: ['selectedFill', 'hoverFill', 'radius', 'paddingInline', 'paddingBlock'] },
        { id: 'label', label: 'Label', required: true, properties: ['label', 'typeStyle', 'colour', 'selectedColour'] },
        { id: 'outline', label: 'Outline', properties: ['border', 'hoverBorder'] },
        { id: 'effect', label: 'Elevation', properties: ['shadow'] },
        { id: 'focus', label: 'Focus indicator', properties: ['focus'] },
      ] },
  }
}

export function segmentTypography(token?: TypographyToken) {
  const defaults = { fontFamily: 'Inter, sans-serif', fontSize: 12, fontWeight: 500, lineHeight: '16px', letterSpacing: '.2px' }
  if (!token) return defaults
  const { lineHeightUnit, lineHeight, ...style } = token
  return { ...defaults, ...style, lineHeight: lineHeight === undefined ? defaults.lineHeight : lineHeightUnit === 'px' ? `${lineHeight}px` : lineHeight }
}

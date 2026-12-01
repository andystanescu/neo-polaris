import { resolveSemanticColours, contrastRatio, primitiveShadeParts, type SemanticBindings } from './colours.ts'
import { resolveProperty, type Foundations, type PropertyValue } from './foundations.ts'
import type { ComponentVersion, Project } from './project.ts'
import type { Documentation } from './documentation.ts'
import { buttonFields, buttonParts, isButtonContract } from './button-contract.ts'

export const componentTypes = ['Button', 'Text Input', 'Switch', 'List Item', 'Tag'] as const
export type ComponentType = typeof componentTypes[number]
export type ComponentAxis = 'variants' | 'sizes' | 'states'
export type ComponentCell = { variant: string; size: string; state: string }
export type ComponentPart = { id: string; label: string; required?: boolean; status?: 'provided' | 'na'; reason?: string; properties: readonly string[] }
export type ComponentCustomProperty = { name: string; kind: 'text' | 'boolean' | 'choice' | 'icon'; options?: readonly string[] }
type CellBindings = Readonly<Record<string, PropertyValue | null>>
type PartDetails = Pick<ComponentPart, 'status' | 'reason'>
export type ComponentCellDetails = {
  parts?: Readonly<Record<string, PartDetails>>
  iconPosition?: ComponentEditorSettings['iconPosition']
}
export type ComponentEditorSettings = {
  type: ComponentType; variants: readonly string[]; sizes: readonly string[]; states: readonly string[]
  cells: Readonly<Record<string, CellBindings>>
  cellDetails?: Readonly<Record<string, ComponentCellDetails>>
  stateBehaviours?: Readonly<Record<string, string>>
  parts: readonly ComponentPart[]; custom?: readonly ComponentCustomProperty[]
  iconPosition?: 'Leading' | 'Trailing' | 'Both'; documentation?: Documentation
  accepted?: Readonly<Record<string, { signature: string; reason: string }>>
  manual?: Readonly<Record<string, { result: 'pass' | 'fail'; at: string; by: string }>>
}
export type ComponentCheck = {
  id: string; label: string; result: 'pass' | 'warning' | 'fail' | 'pending' | 'info'; value: string; signature?: string
  fix?: { partId: string; property?: string; reason?: true; mode?: 'light' | 'dark' }
}

export const componentCellKey = ({ variant, size, state }: ComponentCell) => JSON.stringify([variant, size, state])
export const componentCellLabel = ({ variant, size, state }: ComponentCell) => [variant, size, state].join(' · ')
const axisFields = { variants: 'variant', sizes: 'size', states: 'state' } as const
export function componentStateBehaviour(settings: ComponentEditorSettings, state: string) {
  const behaviours = settings.stateBehaviours
  return behaviours && Object.hasOwn(behaviours, state) ? behaviours[state]! : state.toLowerCase()
}
export function firstComponentCell(settings: ComponentEditorSettings): ComponentCell {
  return { variant: settings.variants[0]!, size: settings.sizes[0]!, state: settings.states[0]! }
}
export function componentCells(settings: ComponentEditorSettings) {
  return settings.sizes.flatMap(size => settings.states.flatMap(state => settings.variants.map(variant => ({ variant, size, state }))))
}

export function componentParts(type: ComponentType, version: ComponentVersion): ComponentPart[] {
  if (type === 'Button') return buttonParts(version)
  const styles = version.structure.styles
  const unique = (list: readonly (string | undefined)[]) => [...new Set(list.filter((key): key is string => Boolean(key)))]
  return [
    { id: 'container', label: type === 'Text Input' ? 'Field' : type === 'Switch' ? 'Track' : 'Container', required: true,
      properties: unique(Object.entries(styles).flatMap(([key, value]) => !['color', 'fontSize', 'fontWeight', 'boxShadow', 'outlineColor', 'borderColor'].includes(key) ? [value] : [])) },
    { id: 'icon', label: type === 'Switch' ? 'Thumb' : 'Icon', properties: ['icon', 'iconColour', 'showIcon'] },
    { id: 'label', label: 'Label', required: true, properties: unique([version.structure.content, styles.color, styles.fontSize, styles.fontWeight]) },
    { id: 'focus', label: 'Focus ring', required: ['Button', 'Text Input', 'Switch'].includes(type), properties: [styles.outlineColor ?? 'focus'] },
    { id: 'effect', label: 'Effect', properties: [styles.boxShadow ?? 'shadow'] },
    { id: 'outline', label: 'Outline', properties: [styles.borderColor ?? 'border'] },
  ]
}

export function openComponent(version: ComponentVersion): ComponentEditorSettings {
  if (version.editor) return version.editor.type === 'Button' ? {
    ...version.editor, parts: buttonParts(version, version.editor.parts),
    iconPosition: version.editor.iconPosition === 'Both' ? 'Leading' : version.editor.iconPosition ?? 'Leading',
  } : version.editor
  const type = version.structure.element === 'button' ? 'Button' : 'Tag'
  return { type, variants: ['Primary'], sizes: ['M'], states: ['Default'], cells: {}, parts: componentParts(type, version) }
}

export function makeComponentVersion(entityId: string, name: string, type: ComponentType = 'Button'): ComponentVersion {
  const version: ComponentVersion = { id: '', entityId, number: '1.0', kind: 'component',
    contract: { purpose: type === 'Button' || type === 'Switch' ? 'action' : 'display', intendedUse: '', behaviour: [], accessibility: [] },
    properties: { label: { kind: 'text', value: name }, fill: { kind: 'text', value: type === 'Button' ? '' : '#f97316' },
      text: { kind: 'text', value: type === 'Button' ? '' : '#0b1424' }, padding: { kind: 'text', value: '12px' },
      radius: { kind: 'text', value: '8px' }, height: { kind: 'text', value: '44px' },
      focus: { kind: 'text', value: type === 'Button' ? 'currentColor' : '#165872' } },
    structure: { element: type === 'Button' || type === 'Switch' ? 'button' : 'span', content: 'label',
      styles: { backgroundColor: 'fill', color: 'text', paddingInline: 'padding', borderRadius: 'radius', minHeight: 'height' } },
  }
  return { ...version, editor: { ...openComponent(version), type, parts: componentParts(type, version) } }
}

export function selectedComponentVersion(version: ComponentVersion, cell: ComponentCell): ComponentVersion {
  if (!version.editor) return version
  const { cells, cellDetails, ...editor } = openComponent(version)
  const id = componentCellKey(cell)
  const properties = { ...version.properties }
  for (const [name, value] of Object.entries(cells[id] ?? {})) {
    if (value === null) delete properties[name]
    else properties[name] = value
  }
  const details = cellDetails?.[id]
  const position = details?.iconPosition ?? editor.iconPosition
  return { ...version, properties, editor: { ...editor, cells: {},
    parts: editor.parts.map(part => ({ ...part, ...details?.parts?.[part.id] })),
    ...(position ? { iconPosition: editor.type === 'Button' && position === 'Both' ? 'Leading' : position } : {}),
  } }
}

export function changeComponentBinding(version: ComponentVersion, cell: ComponentCell, key: string, value: PropertyValue): ComponentVersion {
  const editor = openComponent(version)
  const base = componentCellKey(firstComponentCell(editor))
  const id = componentCellKey(cell)
  const cells = { ...editor.cells }
  if (id !== base) {
    cells[id] = { ...cells[id], [key]: value }
    return { ...version, editor: { ...editor, cells } }
  }
  // Older cells can inherit the base value. Preserve that value (or its absence) before updating the base cell.
  for (const other of componentCells(editor).map(componentCellKey)) {
    if (other !== base && !Object.hasOwn(cells[other] ?? {}, key)) {
      cells[other] = { ...cells[other], [key]: version.properties[key] ?? null }
    }
  }
  const { [key]: _previous, ...remaining } = cells[base] ?? {}
  if (Object.keys(remaining).length) cells[base] = remaining
  else delete cells[base]
  return { ...version, properties: { ...version.properties, [key]: value }, editor: { ...editor, cells } }
}

export function changeComponentCellDetails(version: ComponentVersion, cell: ComponentCell, details: ComponentCellDetails): ComponentVersion {
  const editor = openComponent(version)
  const id = componentCellKey(cell)
  const previous = editor.cellDetails?.[id]
  const parts = { ...previous?.parts }
  for (const [part, change] of Object.entries(details.parts ?? {})) parts[part] = { ...parts[part], ...change }
  return { ...version, editor: { ...editor, cellDetails: {
    ...editor.cellDetails, [id]: { ...previous, ...details, ...(details.parts ? { parts } : {}) },
  } } }
}

function snapshotCellBindings(properties: ComponentVersion['properties'], base: ComponentVersion['properties']): CellBindings {
  return { ...Object.fromEntries(Object.keys(base).filter(key => !Object.hasOwn(properties, key)).map(key => [key, null])), ...properties }
}

export function addComponentAxis(version: ComponentVersion, cell: ComponentCell, axis: ComponentAxis, name: string): ComponentVersion {
  const editor = openComponent(version)
  const label = name.trim()
  if (!label || editor[axis].some(value => value.toLowerCase() === label.toLowerCase())) return version
  const next = { ...editor, [axis]: [...editor[axis], label] }
  const cells = { ...editor.cells }
  const source = selectedComponentVersion(version, cell).properties
  const detail = editor.cellDetails?.[componentCellKey(cell)]
  const details = { ...editor.cellDetails }
  for (const target of componentCells(next).filter(candidate => candidate[axisFields[axis]] === label)) {
    const id = componentCellKey(target)
    cells[id] = snapshotCellBindings(source, version.properties)
    if (detail) details[id] = detail
  }
  return { ...version, editor: { ...next, cells, ...(detail ? { cellDetails: details } : {}) } }
}

export function removeComponentAxis(version: ComponentVersion, axis: ComponentAxis, name: string): ComponentVersion {
  const editor = openComponent(version)
  if (editor[axis].length <= 1 || !editor[axis].includes(name)) return version
  const next = { ...editor, [axis]: editor[axis].filter(value => value !== name) }
  const base = firstComponentCell(next)
  const baseId = componentCellKey(base)
  const changedBase = baseId !== componentCellKey(firstComponentCell(editor))
  const properties = changedBase ? selectedComponentVersion(version, base).properties : version.properties
  const remaining = componentCells(next)
  const ids = new Set(remaining.map(componentCellKey))
  const cells = changedBase ? Object.fromEntries(remaining.flatMap(cell => {
    const id = componentCellKey(cell)
    return id === baseId ? [] : [[id, snapshotCellBindings(selectedComponentVersion(version, cell).properties, properties)]]
  })) : Object.fromEntries(Object.entries(editor.cells).filter(([id]) => ids.has(id)))
  const details = Object.fromEntries(Object.entries(editor.cellDetails ?? {}).filter(([id]) => ids.has(id)))
  const removed = componentCells(editor).map(componentCellKey).filter(id => !ids.has(id))
  const accepted = Object.fromEntries(Object.entries(editor.accepted ?? {}).filter(([id]) => !removed.some(key => id.startsWith(key + ':'))))
  const stateBehaviours = axis === 'states' && editor.stateBehaviours
    ? Object.fromEntries(Object.entries(editor.stateBehaviours).filter(([state]) => state !== name)) : editor.stateBehaviours
  return { ...version, properties, editor: { ...next, cells,
    ...(editor.cellDetails ? { cellDetails: details } : {}), ...(editor.accepted ? { accepted } : {}),
    ...(stateBehaviours ? { stateBehaviours } : {}),
  } }
}

export function renameComponentAxis(version: ComponentVersion, axis: ComponentAxis, previous: string, name: string): ComponentVersion {
  const editor = openComponent(version)
  const label = name.trim()
  if (!label || label === previous || !editor[axis].includes(previous) ||
    editor[axis].some(value => value !== previous && value.toLowerCase() === label.toLowerCase())) return version

  const field = axisFields[axis]
  const renamedCells = new Map(componentCells(editor).filter(cell => cell[field] === previous).map(cell =>
    [componentCellKey(cell), componentCellKey({ ...cell, [field]: label })] as const))
  const renameKeys = <T>(records: Readonly<Record<string, T>>) =>
    Object.fromEntries(Object.entries(records).map(([id, entry]) => [renamedCells.get(id) ?? id, entry]))
  const accepted = editor.accepted && Object.fromEntries(Object.entries(editor.accepted).map(([id, entry]) => {
    const moved = [...renamedCells].find(([from]) => id.startsWith(from + ':'))
    return [moved ? moved[1] + id.slice(moved[0].length) : id, entry]
  }))
  const behaviour = axis === 'states' ? componentStateBehaviour(editor, previous) : undefined
  const stateBehaviours = behaviour && Object.fromEntries([
    ...Object.entries(editor.stateBehaviours ?? {}).filter(([state]) => state !== previous),
    ...(behaviour === label.toLowerCase() ? [] : [[label, behaviour]]),
  ])
  return { ...version, editor: {
    ...editor, [axis]: editor[axis].map(value => value === previous ? label : value), cells: renameKeys(editor.cells),
    ...(editor.cellDetails ? { cellDetails: renameKeys(editor.cellDetails) } : {}),
    ...(accepted ? { accepted } : {}),
    ...(stateBehaviours ? { stateBehaviours } : {}),
  } }
}

export function publishedBindingOptions(kind: PropertyValue['kind'], foundations: Foundations, bindings: SemanticBindings) {
  const values = kind === 'text' ? {} : foundations[kind] ?? {}
  return Object.entries(values).filter(([id, value]) => value !== undefined &&
    (kind !== 'colours' || !primitiveShadeParts(id) || Object.hasOwn(bindings, id)))
}

export function resolvedComponentBindings(version: ComponentVersion, foundations: Foundations, bindings: SemanticBindings, mode: 'light' | 'dark') {
  const themed = { ...foundations, colours: resolveSemanticColours(foundations.colours, bindings, mode) }
  return Object.fromEntries(Object.entries(version.properties).map(([key, property]) => {
    try { return [key, resolveProperty(themed, property)] } catch { return [key, undefined] }
  })) as Record<string, string | number | undefined>
}

export function componentChecks(version: ComponentVersion, cell: ComponentCell, foundations: Foundations, bindings: SemanticBindings): ComponentCheck[] {
  const selected = selectedComponentVersion(version, cell)
  const editor = openComponent(selected)
  const state = componentStateBehaviour(editor, cell.state)
  const id = componentCellKey(cell)
  const checks: ComponentCheck[] = []
  const styles = selected.structure.styles
  const button = isButtonContract(selected) ? buttonFields(selected) : undefined
  const provided = (partId: string) => editor.parts.find(part => part.id === partId)?.status !== 'na'
  for (const mode of ['light', 'dark'] as const) {
    const values = resolvedComponentBindings(selected, foundations, bindings, mode)
    const colours = resolveSemanticColours(foundations.colours, bindings, mode)
    const surface = colours['colour.bg.surface'] ?? colours['colour.surface']
    const fill = provided('container') ? values[button?.fill ?? styles.backgroundColor ?? ''] : surface
    for (const [kind, partId, property, threshold] of [['Label on fill', 'label', button?.ink ?? styles.color, 4.5], ['Icon on fill', 'icon', 'iconColour', 3],
      ['Boundary on surface', 'outline', button?.outline ?? styles.borderColor, 3],
      ['Focus ring on surface', 'focus', button?.focus ?? styles.outlineColor ?? 'focus', 3]] as const) {
      if (!property || (kind === 'Boundary on surface' && !selected.properties[property]) || (kind === 'Label on fill' && !provided('label')) ||
        (kind === 'Icon on fill' && (!provided('icon') || values.showIcon !== 'true')) ||
        (kind === 'Boundary on surface' && !provided('outline')) ||
        (kind === 'Focus ring on surface' && (state !== 'focus' || !provided('focus')))) continue
      const foreground = kind === 'Focus ring on surface' && button && values[property] === 'currentColor'
        ? values[button.ink] : values[property]
      const inward = button && Number.parseFloat(String(values[button.focusOffset] ?? '0')) < 0
      const backdrop = kind === 'Focus ring on surface' && inward ? fill : kind.endsWith('on surface') ? surface : fill
      const ratio = typeof foreground === 'string' && typeof backdrop === 'string' ? contrastRatio(foreground, backdrop) : undefined
      const key = id + ':' + kind + ':' + mode
      const signature = JSON.stringify([selected.properties[property], selected.properties[styles.backgroundColor ?? ''], foreground, backdrop])
      const decorative = kind === 'Icon on fill' && Boolean(values[selected.structure.content ?? ''])
      const result = state === 'disabled' ? 'info' : ratio === undefined ? 'pending'
        : ratio < threshold && !decorative ? 'fail' : ratio < threshold + .5 ? 'warning' : 'pass'
      const accepted = result === 'warning' && editor.accepted?.[key]?.signature === signature
      checks.push({ id: key, label: kind + ' · ' + (mode === 'light' ? 'Light' : 'Dark'), signature,
        result: accepted ? 'info' : result, value: accepted ? 'Accepted' : ratio === undefined ? 'Unavailable' : ratio.toFixed(2) + ':1',
        ...(result === 'fail' ? { fix: { partId, property, mode } } : {}) })
    }
  }
  const values = resolvedComponentBindings(selected, foundations, bindings, 'light')
  const heightProperty = styles.minHeight ?? styles.height
  const size = values[heightProperty ?? '']
  const height = typeof size === 'number' ? size : typeof size === 'string' && /^\d+(?:\.\d+)?px$/.test(size) ? Number.parseFloat(size) : undefined
  if (version.structure.element === 'button') checks.push({ id: id + ':size', label: 'Target height',
    result: height === undefined ? 'pending' : height < 24 ? 'fail' : height < 44 ? 'warning' : 'pass',
    value: height === undefined ? 'Measure in context' : height + ' px',
    ...(heightProperty && height !== undefined && height < 24 ? { fix: { partId: 'container', property: heightProperty } } : {}) })
  const missingParts = editor.parts.filter(part => part.required && (part.status === 'na' ? !part.reason?.trim() :
    Boolean(version.editor) && !part.properties.some(property => {
      const value = selected.properties[property]
      return value && (value.kind !== 'text' || value.value.trim())
    })))
  for (const part of missingParts) {
    const property = part.properties[0]
    checks.push({ id: id + ':parts:' + part.id, label: 'Required parts', result: 'fail', value: part.label,
      fix: part.status === 'na' ? { partId: part.id, reason: true } : { partId: part.id, ...(property ? { property } : {}) } })
  }
  return checks
}

export function componentConsumers(project: Project, entityId: string) {
  const versions = Object.values(project.versions).filter(item => item !== undefined)
  const linked = new Set(versions.filter(item => item.entityId === entityId).map(item => item.id))
  for (const kind of ['pattern', 'layout'] as const) for (const version of versions) {
    if (version.kind === kind && version.regions.some(region => region.items.some(item => linked.has(item.versionId)))) linked.add(version.id)
  }
  return Object.values(project.entities).filter(entity => entity && entity.id !== entityId &&
    versions.some(version => version.entityId === entity.id && linked.has(version.id))).filter(entity => entity !== undefined)
}

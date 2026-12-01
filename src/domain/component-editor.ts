import { resolveSemanticColours, contrastRatio, primitiveShadeParts, type SemanticBindings } from './colours.ts'
import { resolveProperty, type Foundations, type PropertyValue } from './foundations.ts'
import type { ComponentVersion, Project } from './project.ts'
import type { Documentation } from './documentation.ts'

export const componentTypes = ['Button', 'Text Input', 'Switch', 'List Item', 'Tag'] as const
export type ComponentType = typeof componentTypes[number]
export type ComponentAxis = 'variants' | 'sizes' | 'states'
export type ComponentCell = { variant: string; size: string; state: string }
export type ComponentPart = { id: string; label: string; required?: boolean; status?: 'provided' | 'na'; reason?: string; properties: readonly string[] }
export type ComponentCustomProperty = { name: string; kind: 'text' | 'boolean' | 'choice' | 'icon'; options?: readonly string[] }
export type ComponentEditorSettings = {
  type: ComponentType; variants: readonly string[]; sizes: readonly string[]; states: readonly string[]
  cells: Readonly<Record<string, Readonly<Record<string, PropertyValue>>>>
  parts: readonly ComponentPart[]; custom?: readonly ComponentCustomProperty[]
  iconPosition?: 'Leading' | 'Trailing' | 'Both'; documentation?: Documentation
  accepted?: Readonly<Record<string, { signature: string; reason: string }>>
  manual?: Readonly<Record<string, { result: 'pass' | 'fail'; at: string; by: string }>>
}
export type ComponentCheck = {
  id: string; label: string; result: 'pass' | 'warning' | 'fail' | 'pending' | 'info'; value: string; signature?: string
}

export const componentCellKey = ({ variant, size, state }: ComponentCell) => JSON.stringify([variant, size, state])
export const componentCellLabel = ({ variant, size, state }: ComponentCell) => [variant, size, state].join(' · ')
export function firstComponentCell(settings: ComponentEditorSettings): ComponentCell {
  return { variant: settings.variants[0]!, size: settings.sizes[0]!, state: settings.states[0]! }
}
export function componentCells(settings: ComponentEditorSettings) {
  return settings.sizes.flatMap(size => settings.states.flatMap(state => settings.variants.map(variant => ({ variant, size, state }))))
}

export function componentParts(type: ComponentType, version: ComponentVersion): ComponentPart[] {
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
  if (version.editor) return version.editor
  const type = version.structure.element === 'button' ? 'Button' : 'Tag'
  return { type, variants: ['Primary'], sizes: ['M'], states: ['Default'], cells: {}, parts: componentParts(type, version) }
}

export function makeComponentVersion(entityId: string, name: string, type: ComponentType = 'Button'): ComponentVersion {
  const version: ComponentVersion = { id: '', entityId, number: '1.0', kind: 'component',
    contract: { purpose: type === 'Button' || type === 'Switch' ? 'action' : 'display', intendedUse: '', behaviour: [], accessibility: [] },
    properties: { label: { kind: 'text', value: name }, fill: { kind: 'text', value: '#f97316' },
      text: { kind: 'text', value: '#0b1424' }, padding: { kind: 'text', value: '12px' },
      radius: { kind: 'text', value: '8px' }, height: { kind: 'text', value: '44px' },
      focus: { kind: 'text', value: '#165872' } },
    structure: { element: type === 'Button' || type === 'Switch' ? 'button' : 'span', content: 'label',
      styles: { backgroundColor: 'fill', color: 'text', paddingInline: 'padding', borderRadius: 'radius', minHeight: 'height' } },
  }
  return { ...version, editor: { ...openComponent(version), type, parts: componentParts(type, version) } }
}

export function selectedComponentVersion(version: ComponentVersion, cell: ComponentCell): ComponentVersion {
  return { ...version, properties: { ...version.properties, ...openComponent(version).cells[componentCellKey(cell)] } }
}

export function changeComponentBinding(version: ComponentVersion, cell: ComponentCell, key: string, value: PropertyValue,
  across: 'cell' | 'states' | 'variants' = 'cell'): ComponentVersion {
  const editor = openComponent(version)
  const base = componentCellKey(firstComponentCell(editor))
  const targets = across === 'cell' ? [cell] : componentCells(editor).filter(entry => entry.size === cell.size &&
    (across === 'states' ? entry.variant === cell.variant : entry.state === cell.state))
  const properties = { ...version.properties }, cells = { ...editor.cells }
  for (const target of targets) {
    const id = componentCellKey(target)
    if (id === base) {
      properties[key] = value
      if (cells[id]) {
        const { [key]: _previous, ...rest } = cells[id]
        cells[id] = rest
      }
    } else cells[id] = { ...cells[id], [key]: value }
  }
  return { ...version, properties, editor: { ...editor, cells } }
}

export function addComponentAxis(version: ComponentVersion, cell: ComponentCell, axis: ComponentAxis, name: string): ComponentVersion {
  const editor = openComponent(version)
  const label = name.trim()
  if (!label || editor[axis].some(value => value.toLowerCase() === label.toLowerCase())) return version
  const key = { variants: 'variant', sizes: 'size', states: 'state' }[axis] as keyof ComponentCell
  const next = { ...editor, [axis]: [...editor[axis], label] }
  const cells = { ...editor.cells }
  const source = selectedComponentVersion(version, cell).properties
  for (const target of componentCells(next).filter(candidate => candidate[key] === label)) cells[componentCellKey(target)] = source
  return { ...version, editor: { ...next, cells } }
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
  const editor = openComponent(version)
  const id = componentCellKey(cell)
  const checks: ComponentCheck[] = []
  const styles = selected.structure.styles
  const provided = (partId: string) => editor.parts.find(part => part.id === partId)?.status !== 'na'
  for (const mode of ['light', 'dark'] as const) {
    const values = resolvedComponentBindings(selected, foundations, bindings, mode)
    const fill = values[styles.backgroundColor ?? '']
    const colours = resolveSemanticColours(foundations.colours, bindings, mode)
    const surface = colours['colour.bg.surface'] ?? colours['colour.surface']
    for (const [kind, property, threshold] of [['Label on fill', styles.color, 4.5], ['Icon on fill', 'iconColour', 3],
      ['Boundary on surface', styles.borderColor, 3], ['Focus ring on surface', styles.outlineColor ?? 'focus', 3]] as const) {
      if (!property || (kind === 'Label on fill' && !provided('label')) ||
        (kind === 'Icon on fill' && (!provided('icon') || values.showIcon !== 'true')) ||
        (kind === 'Boundary on surface' && !provided('outline')) ||
        (kind === 'Focus ring on surface' && (cell.state.toLowerCase() !== 'focus' || !provided('focus')))) continue
      const foreground = values[property]
      const backdrop = kind.endsWith('on surface') ? surface : fill
      const ratio = typeof foreground === 'string' && typeof backdrop === 'string' ? contrastRatio(foreground, backdrop) : undefined
      const key = id + ':' + kind + ':' + mode
      const signature = JSON.stringify([selected.properties[property], selected.properties[styles.backgroundColor ?? ''], foreground, backdrop])
      const decorative = kind === 'Icon on fill' && Boolean(values[selected.structure.content ?? ''])
      const result = cell.state.toLowerCase() === 'disabled' ? 'info' : ratio === undefined ? 'pending'
        : ratio < threshold && !decorative ? 'fail' : ratio < threshold + .5 ? 'warning' : 'pass'
      const accepted = result === 'warning' && editor.accepted?.[key]?.signature === signature
      checks.push({ id: key, label: kind + ' · ' + (mode === 'light' ? 'Light' : 'Dark'), signature,
        result: accepted ? 'info' : result, value: accepted ? 'Accepted' : ratio === undefined ? 'Unavailable' : ratio.toFixed(2) + ':1' })
    }
  }
  const values = resolvedComponentBindings(selected, foundations, bindings, 'light')
  const size = values[styles.minHeight ?? styles.height ?? '']
  const height = typeof size === 'number' ? size : typeof size === 'string' && /^\d+(?:\.\d+)?px$/.test(size) ? Number.parseFloat(size) : undefined
  if (version.structure.element === 'button') checks.push({ id: id + ':size', label: 'Target height',
    result: height === undefined ? 'pending' : height < 24 ? 'fail' : height < 44 ? 'warning' : 'pass',
    value: height === undefined ? 'Measure in context' : height + ' px' })
  const missingParts = editor.parts.filter(part => part.required && (part.status === 'na' ? !part.reason?.trim() :
    Boolean(version.editor) && !part.properties.some(property => {
      const value = selected.properties[property]
      return value && (value.kind !== 'text' || value.value.trim())
    })))
  if (missingParts.length) checks.push({ id: id + ':parts', label: 'Required parts', result: 'fail', value: missingParts.map(part => part.label).join(', ') })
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

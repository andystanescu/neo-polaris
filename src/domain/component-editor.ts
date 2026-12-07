import { resolveSemanticColours, contrastRatio, primitiveShadeParts, type SemanticBindings } from './colours.ts'
import { resolveProperty, type Foundations, type PropertyValue } from './foundations.ts'
import type { ComponentVersion, Project } from './project.ts'
import type { Documentation } from './documentation.ts'
import type { DarkElevationStyles } from './elevation.ts'
import { buttonAccessibleName, buttonDimensionValue, buttonDimensions, buttonFields, buttonIconVisible, buttonLabel, buttonParts,
  isButtonContract } from './button-contract.ts'

import { makeSegmentVersion } from './segmented-pattern.ts'
import { makeFilterDesignVersion } from './filter-tag-design.ts'

export const componentTypes = ['Button', 'Text Input', 'Switch', 'List Item', 'Tag', 'Segment', 'Filter Tag'] as const
const interactiveComponentStates = ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled'] as const
const activeComponentStates = ['Active', 'Active + Hover', 'Active + Focus'] as const
const componentStateOrder = ['default', 'hover', 'focus', 'active', 'disabled', 'active + hover', 'active + focus']
export type ComponentType = typeof componentTypes[number]
export type ComponentAxis = 'variants' | 'sizes' | 'states'
export type ComponentCell = { variant: string; size: string; state: string }
export type ComponentEditScope = 'cell' | 'variant'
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
  variantStates?: Readonly<Record<string, readonly string[]>>
  persistentActive?: Readonly<Record<string, boolean>>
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
export const componentStateLabel = (state: string) => state.replace(/^active\s*\+?\s*(hover|focus)$/i,
  (_, action: string) => `Active ${action[0]!.toUpperCase()}${action.slice(1).toLowerCase()}`)
export const componentCellLabel = ({ variant, size, state }: ComponentCell) => [variant, size, componentStateLabel(state)].join(' · ')
const axisFields = { variants: 'variant', sizes: 'size', states: 'state' } as const
const stateName = (state: string) => state.trim().toLowerCase().replace(/^active\s*\+?\s*(hover|focus)$/, 'active + $1')

export function componentStateBehaviour(settings: ComponentEditorSettings, state: string) {
  const name = stateName(state)
  if ([...interactiveComponentStates, ...activeComponentStates].some(standard => standard.toLowerCase() === name)) return name
  const behaviours = settings.stateBehaviours
  return behaviours && Object.hasOwn(behaviours, state) ? behaviours[state]! : name
}
export function showsComponentFocus(settings: ComponentEditorSettings, state: string, keyboardFocused = false) {
  const status = settings.parts.find(part => part.id === 'focus')?.status
  const behaviour = componentStateBehaviour(settings, state)
  return status !== 'na' && (status === 'provided' || behaviour === 'focus' || behaviour === 'active + focus' || keyboardFocused)
}

export function componentStateRows(settings: ComponentEditorSettings) {
  const order = settings.type === 'Filter Tag' ? ['default', 'hover', 'focus', 'pressed', 'disabled'] : componentStateOrder
  const rank = (state: string) => {
    const index = order.indexOf(componentStateBehaviour(settings, state))
    return index === -1 ? order.length : index
  }
  return [...settings.states].sort((a, b) => rank(a) - rank(b))
}

function stateAppliesToVariant(settings: ComponentEditorSettings, state: string, variant: string) {
  if (settings.type === 'Filter Tag' && componentStateBehaviour(settings, state) === 'disabled') {
    const kind = settings.cells[componentCellKey({ variant, size: settings.sizes[0]!, state: settings.states[0]! })]?.kind
    return kind?.kind !== 'text' || kind.value !== 'more'
  }
  return settings.type !== 'Button' || !isActiveState(settings, state) || hasPersistentActiveState(settings, variant)
}

export function variantComponentStates(settings: ComponentEditorSettings, variant: string) {
  return componentStateRows(settings).filter(state => stateAppliesToVariant(settings, state, variant))
}

export function hasPersistentActiveState(settings: ComponentEditorSettings, variant: string) {
  return settings.type === 'Button' && settings.persistentActive?.[variant] === true
}

export function changePersistentActiveState(version: ComponentVersion, variant: string, enabled: boolean): ComponentVersion {
  const editor = openComponent(version)
  if (editor.type !== 'Button' || !editor.variants.includes(variant) || hasPersistentActiveState(editor, variant) === enabled) return version
  const next = { ...editor, persistentActive: { ...editor.persistentActive, [variant]: enabled } }
  if (!enabled) return { ...version, editor: next }
  const sourceState = variantComponentStates(editor, variant)[0]!
  const baseId = componentCellKey(baseComponentCell(editor))
  const newCells = componentCells(next).filter(cell => cell.variant === variant && isActiveState(next, cell.state) &&
    componentCellKey(cell) !== baseId && !Object.hasOwn(editor.cells, componentCellKey(cell)))
  return copyComponentCells(version, next, newCells, cell => ({ ...cell, state: sourceState }))
}

export function isActiveState(settings: ComponentEditorSettings, state: string) {
  const behaviour = componentStateBehaviour(settings, state)
  return activeComponentStates.some(name => name.toLowerCase() === behaviour)
}

export function availableComponentStates(settings: ComponentEditorSettings, replacing?: string) {
  const names = new Set(settings.states.map(stateName))
  const canAddActive = (!replacing || canRemoveComponentState(settings, replacing)) &&
    settings.variants.some(variant => hasPersistentActiveState(settings, variant))
  const choices = canAddActive
    ? [...interactiveComponentStates, ...activeComponentStates] : interactiveComponentStates
  return componentStateRows({ ...settings, states: choices.filter(state => !names.has(stateName(state))) })
}

export function canRemoveComponentState(settings: ComponentEditorSettings, state: string) {
  return settings.states.some(other => other !== state && (settings.type !== 'Button' || !isActiveState(settings, other)))
}

export function firstComponentCell(settings: ComponentEditorSettings): ComponentCell {
  const variant = settings.variants[0]!
  return { variant, size: settings.sizes[0]!, state: variantComponentStates(settings, variant)[0]! }
}

function baseComponentCell(settings: ComponentEditorSettings): ComponentCell {
  // Stored bindings follow insertion order even when the matrix displays a different order.
  return { variant: settings.variants[0]!, size: settings.sizes[0]!, state: settings.states[0]! }
}

function storedComponentCells(settings: ComponentEditorSettings) {
  return settings.sizes.flatMap(size => settings.variants.flatMap(variant => settings.states.map(state => ({ variant, size, state }))))
}

function hasStoredCell(settings: ComponentEditorSettings, id: string) {
  return Object.hasOwn(settings.cells, id) || Boolean(settings.cellDetails?.[id]) || id === componentCellKey(baseComponentCell(settings))
}
export function componentCells(settings: ComponentEditorSettings) {
  return settings.sizes.flatMap(size => settings.variants.flatMap(variant =>
    variantComponentStates(settings, variant).map(state => ({ variant, size, state }))))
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
  if (version.editor) {
    const { variantStates, ...settings } = version.editor
    if (variantStates) settings.states = [...new Set(settings.variants.flatMap(variant =>
      Object.hasOwn(variantStates, variant) ? variantStates[variant]! : settings.states))]
    if (settings.type !== 'Button') return settings
    if (settings.states.every(state => isActiveState(settings, state))) settings.states = [...settings.states, 'Default']
    return { ...settings, parts: buttonParts(version, settings.parts),
      iconPosition: settings.iconPosition === 'Both' ? 'Leading' : settings.iconPosition ?? 'Leading' }
  }
  const type = version.structure.element === 'button' ? 'Button' : 'Tag'
  return { type, variants: ['Primary'], sizes: ['M'], states: ['Default'], cells: {}, parts: componentParts(type, version) }
}

export function makeComponentVersion(entityId: string, name: string, type: ComponentType = 'Button'): ComponentVersion {
  if (type === 'Segment') return makeSegmentVersion(entityId, name, { colours: {}, spacing: {}, radii: {}, breakpoints: {} })
  if (type === 'Filter Tag') return makeFilterDesignVersion(entityId, name,
    { colours: {}, spacing: {}, radii: {}, breakpoints: {} }, false)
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

function editCellKeys(editor: ComponentEditorSettings, cell: ComponentCell, scope: ComponentEditScope) {
  return scope === 'variant' ? variantComponentStates(editor, cell.variant).map(state => componentCellKey({ ...cell, state }))
    : [componentCellKey(cell)]
}

export function changeComponentBinding(version: ComponentVersion, cell: ComponentCell, key: string, value: PropertyValue,
  scope: ComponentEditScope = 'cell'): ComponentVersion {
  const editor = openComponent(version)
  const base = componentCellKey(baseComponentCell(editor))
  const targets = editCellKeys(editor, cell, scope)
  const cells = { ...editor.cells }
  for (const id of targets) if (id !== base) cells[id] = { ...cells[id], [key]: value }
  if (!targets.includes(base)) return { ...version, editor: { ...editor, cells } }
  // Older cells can inherit the base value. Preserve that value (or its absence) before updating the base cell.
  for (const candidate of storedComponentCells(editor)) {
    const other = componentCellKey(candidate)
    if (other !== base && (stateAppliesToVariant(editor, candidate.state, candidate.variant) || hasStoredCell(editor, other)) &&
      !Object.hasOwn(cells[other] ?? {}, key)) {
      cells[other] = { ...cells[other], [key]: version.properties[key] ?? null }
    }
  }
  const { [key]: _previous, ...remaining } = cells[base] ?? {}
  if (Object.keys(remaining).length) cells[base] = remaining
  else delete cells[base]
  return { ...version, properties: { ...version.properties, [key]: value }, editor: { ...editor, cells } }
}

export function changeComponentCellDetails(version: ComponentVersion, cell: ComponentCell, details: ComponentCellDetails,
  scope: ComponentEditScope = 'cell'): ComponentVersion {
  const editor = openComponent(version)
  const cellDetails = { ...editor.cellDetails }
  for (const id of editCellKeys(editor, cell, scope)) {
    const previous = cellDetails[id]
    const parts = { ...previous?.parts }
    for (const [part, change] of Object.entries(details.parts ?? {})) parts[part] = { ...parts[part], ...change }
    cellDetails[id] = { ...previous, ...details, ...(details.parts ? { parts } : {}) }
  }
  return { ...version, editor: { ...editor, cellDetails } }
}

function snapshotCellBindings(properties: ComponentVersion['properties'], base: ComponentVersion['properties']): CellBindings {
  return { ...Object.fromEntries(Object.keys(base).filter(key => !Object.hasOwn(properties, key)).map(key => [key, null])), ...properties }
}

function copyComponentCells(version: ComponentVersion, next: ComponentEditorSettings, targets: readonly ComponentCell[],
  sourceFor: (target: ComponentCell) => ComponentCell): ComponentVersion {
  const cells = { ...next.cells }
  let details: Record<string, ComponentCellDetails> | undefined
  for (const target of targets) {
    const id = componentCellKey(target)
    const source = sourceFor(target)
    cells[id] = snapshotCellBindings(selectedComponentVersion(version, source).properties, version.properties)
    const detail = next.cellDetails?.[componentCellKey(source)]
    if (detail && !next.cellDetails?.[id]) (details ??= { ...next.cellDetails })[id] = detail
  }
  return { ...version, editor: { ...next, cells, ...(details ? { cellDetails: details } : {}) } }
}

export function addComponentAxis(version: ComponentVersion, cell: ComponentCell, axis: ComponentAxis, name: string,
  options: { persistentActive?: boolean } = {}): ComponentVersion {
  const editor = openComponent(version)
  const label = name.trim()
  const comparable = axis === 'states' ? stateName : (value: string) => value.toLowerCase()
  if (!label || editor[axis].some(value => comparable(value) === comparable(label))) return version
  if (axis === 'states' && isActiveState(editor, label) && !editor.variants.some(variant => hasPersistentActiveState(editor, variant))) return version
  const next = { ...editor, [axis]: [...editor[axis], label] }
  if (axis === 'variants' && options.persistentActive && editor.type === 'Button') {
    next.persistentActive = { ...editor.persistentActive, [label]: true }
  }
  const targets = (axis === 'sizes' ? storedComponentCells(next) : componentCells(next))
    .filter(candidate => candidate[axisFields[axis]] === label && (axis !== 'sizes' ||
      stateAppliesToVariant(next, candidate.state, candidate.variant) || hasStoredCell(editor, componentCellKey({ ...candidate, size: cell.size }))))
  return copyComponentCells(version, next, targets, target => {
    if (axis === 'sizes') return { ...target, size: cell.size }
    if (axis === 'states') {
      const states = variantComponentStates(editor, target.variant)
      return { ...target, state: states.includes(cell.state) ? cell.state : states[0]! }
    }
    if (stateAppliesToVariant(next, cell.state, target.variant)) return cell
    return { ...cell, state: variantComponentStates(editor, cell.variant).find(state => !isActiveState(editor, state)) ?? cell.state }
  })
}

export function removeComponentAxis(version: ComponentVersion, axis: ComponentAxis, name: string): ComponentVersion {
  const editor = openComponent(version)
  if (editor[axis].length <= 1 || !editor[axis].includes(name) || (axis === 'states' && !canRemoveComponentState(editor, name))) return version
  const next = { ...editor, [axis]: editor[axis].filter(value => value !== name) }
  if (axis === 'variants') {
    if (editor.persistentActive) next.persistentActive = Object.fromEntries(Object.entries(editor.persistentActive).filter(([key]) => key !== name))
  }
  const base = baseComponentCell(next)
  const baseId = componentCellKey(base)
  const changedBase = baseId !== componentCellKey(baseComponentCell(editor))
  const properties = changedBase ? selectedComponentVersion(version, base).properties : version.properties
  const remaining = storedComponentCells(next)
  const ids = new Set(remaining.map(componentCellKey))
  const cells = changedBase ? Object.fromEntries(remaining.flatMap(cell => {
    const id = componentCellKey(cell)
    return id === baseId || (!stateAppliesToVariant(next, cell.state, cell.variant) && !hasStoredCell(editor, id)) ? []
      : [[id, snapshotCellBindings(selectedComponentVersion(version, cell).properties, properties)]]
  })) : Object.fromEntries(Object.entries(editor.cells).filter(([id]) => ids.has(id)))
  const details = Object.fromEntries(Object.entries(editor.cellDetails ?? {}).filter(([id]) => ids.has(id)))
  const removed = storedComponentCells(editor).map(componentCellKey).filter(id => !ids.has(id))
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
  const comparable = axis === 'states' ? stateName : (value: string) => value.toLowerCase()
  if (!label || label === previous || !editor[axis].includes(previous) ||
    editor[axis].some(value => value !== previous && comparable(value) === comparable(label)) ||
    (axis === 'states' && isActiveState(editor, label) && !availableComponentStates(editor, previous).some(state => stateName(state) === stateName(label)))) return version
  const next = { ...editor, [axis]: editor[axis].map(value => value === previous ? label : value) }
  if (axis === 'variants') {
    if (editor.persistentActive) next.persistentActive = Object.fromEntries(Object.entries(editor.persistentActive).map(([key, value]) => [key === previous ? label : key, value]))
  }

  const field = axisFields[axis]
  const renamedCells = new Map(storedComponentCells(editor).filter(cell => cell[field] === previous).map(cell =>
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
    ...next, cells: renameKeys(editor.cells),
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

export function componentDarkElevation(version: ComponentVersion, styles?: DarkElevationStyles) {
  const property = isButtonContract(version) ? buttonFields(version).shadow : version.structure.styles.boxShadow
  const binding = property ? version.properties[property] : undefined
  return binding?.kind === 'elevation' && styles && Object.hasOwn(styles, binding.token) ? styles[binding.token] : undefined
}

export function componentChecks(version: ComponentVersion, cell: ComponentCell, foundations: Foundations, bindings: SemanticBindings,
  iconDetails?: Project['iconDetails'], darkElevation?: DarkElevationStyles): ComponentCheck[] {
  const selected = selectedComponentVersion(version, cell)
  const editor = openComponent(selected)
  const state = componentStateBehaviour(editor, cell.state)
  const showsFocus = showsComponentFocus(editor, cell.state)
  const id = componentCellKey(cell)
  const checks: ComponentCheck[] = []
  const styles = selected.structure.styles
  const button = isButtonContract(selected) ? buttonFields(selected) : undefined
  const fillProperty = button?.fill ?? styles.backgroundColor ?? styles['background-color'] ?? styles.background
  const labelColourProperty = button?.ink ?? styles.color
  const provided = (partId: string) => editor.parts.find(part => part.id === partId)?.status !== 'na'
  const values = resolvedComponentBindings(selected, foundations, bindings, 'light')
  const iconVisible = button ? buttonIconVisible(selected) && typeof values.icon === 'string' && Boolean(foundations.icons?.[values.icon])
    : provided('icon') && values.showIcon === 'true'
  const labelText = button ? buttonLabel(selected, values) : provided('label') ? values[selected.structure.content ?? ''] : undefined
  const labelVisible = typeof labelText === 'string' && labelText.trim().length > 0
  const iconOnly = Boolean(button && iconVisible && !labelVisible)
  const icon = typeof values.icon === 'string' ? iconDetails?.[values.icon] : undefined
  const decorativeIcon = labelVisible && (icon?.decorative ?? true)
  for (const mode of ['light', 'dark'] as const) {
    const values = resolvedComponentBindings(selected, foundations, bindings, mode)
    const colours = resolveSemanticColours(foundations.colours, bindings, mode)
    const surface = colours['colour.bg.surface'] ?? colours['colour.surface']
    const selectedFill = (mode === 'dark' ? componentDarkElevation(selected, darkElevation)?.backgroundColor : undefined)
      ?? (fillProperty ? values[fillProperty] : undefined)
    const fill = !provided('container') || selectedFill === 'transparent' ? surface : selectedFill
    const labelColour = provided('label') && labelColourProperty ? values[labelColourProperty] : undefined
    const iconBinding = selected.properties.iconColour
    const iconColour = values.iconColour
    const iconInherits = !iconBinding || (iconBinding.kind === 'text' && !iconBinding.value.trim()) ||
      (typeof iconColour === 'string' && iconColour.toLowerCase() === 'currentcolor')
    for (const [kind, partId, property, threshold] of [['Label on fill', 'label', labelColourProperty, 4.5], ['Icon on fill', 'icon', 'iconColour', 3],
      ['Boundary on surface', 'outline', button?.outline ?? styles.borderColor, 3],
      ['Focus ring on surface', 'focus', button?.focus ?? styles.outlineColor ?? 'focus', 3]] as const) {
      if (!property || (kind === 'Boundary on surface' && !selected.properties[property]) || (kind === 'Label on fill' && !labelVisible) ||
        (kind === 'Icon on fill' && !iconVisible) ||
        (kind === 'Boundary on surface' && !provided('outline')) ||
        (kind === 'Focus ring on surface' && !showsFocus)) continue
      const foreground = kind === 'Icon on fill' && iconInherits ? labelColour
        : kind === 'Focus ring on surface' && values[property] === 'currentColor' ? labelColour : values[property]
      const inward = button && Number.parseFloat(String(values[button.focusOffset] ?? '0')) < 0
      const backdrop = kind === 'Focus ring on surface' && inward ? fill : kind.endsWith('on surface') ? surface : fill
      const ratio = typeof foreground === 'string' && typeof backdrop === 'string' ? contrastRatio(foreground, backdrop, surface) : undefined
      const key = id + ':' + kind + ':' + mode
      const signature = JSON.stringify([selected.properties[property], fillProperty && selected.properties[fillProperty], foreground, backdrop,
        ...(typeof backdrop === 'string' && /^#(?:[\da-f]{4}|[\da-f]{8})$/i.test(backdrop) ? [surface] : [])])
      const decorative = kind === 'Icon on fill' && decorativeIcon
      const result = state === 'disabled' ? 'info' : ratio === undefined ? 'pending'
        : ratio < threshold && !decorative ? 'fail' : ratio < threshold + .5 ? 'warning' : 'pass'
      const accepted = result === 'warning' && editor.accepted?.[key]?.signature === signature
      checks.push({ id: key, label: kind + ' · ' + (mode === 'light' ? 'Light' : 'Dark'), signature,
        result: accepted ? 'info' : result, value: accepted ? 'Accepted' : ratio === undefined
          ? (typeof backdrop === 'string' ? 'Foreground contrast unavailable' : 'Background colour unavailable') : ratio.toFixed(2) + ':1',
        ...(result === 'fail' ? { fix: { partId, property, mode } } : {}) })
    }
  }
  const heightProperty = button?.minHeight ?? styles.minHeight ?? styles.height
  const minHeight = button && buttonDimensions(selected).find(field => field.style === 'minHeight')
  const size = minHeight ? buttonDimensionValue(selected, values, minHeight) : values[heightProperty ?? '']
  const height = typeof size === 'number' ? size : typeof size === 'string' && /^\d+(?:\.\d+)?px$/.test(size) ? Number.parseFloat(size) : undefined
  if (version.structure.element === 'button') checks.push({ id: id + ':size', label: 'Target height',
    result: height === undefined ? 'pending' : height < 24 ? 'fail' : height < 44 ? 'warning' : 'pass',
    value: height === undefined ? 'Measure in context' : height + ' px',
    ...(heightProperty && height !== undefined && height < 24 ? { fix: { partId: button ? 'sizeShape' : 'container', property: heightProperty } } : {}) })
  if (button && iconOnly && !buttonAccessibleName(selected, values)) checks.push({ id: id + ':accessible-name',
    label: 'Accessible name', result: 'fail', value: 'Name the icon-only button’s action',
    fix: { partId: 'label', property: button.accessibleName } })
  const missingParts = editor.parts.filter(part => part.required && !(iconOnly && part.id === 'label') &&
    (part.status === 'na' ? part.id !== 'focus' && !part.reason?.trim() :
    Boolean(version.editor) && !(button && part.id === 'container') && !part.properties.some(property => {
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
  for (const version of versions) {
    if (version.kind === 'component' && version.structure.filterTag?.entityId === entityId) linked.add(version.id)
  }
  for (const kind of ['pattern', 'layout'] as const) for (const version of versions) {
    if (version.kind === kind && version.regions.some(region => region.items.some(item => linked.has(item.versionId)))) linked.add(version.id)
  }
  return Object.values(project.entities).filter(entity => entity && entity.id !== entityId &&
    versions.some(version => version.entityId === entity.id && linked.has(version.id))).filter(entity => entity !== undefined)
}

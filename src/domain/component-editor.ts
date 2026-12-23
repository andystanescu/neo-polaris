import { resolveSemanticColours, contrastRatio, primitiveShadeParts, type SemanticBindings } from './colours.ts'
import { listFoundationOptions, resolveProperty, type Foundations, type PropertyValue } from './foundations.ts'
import type { ComponentVersion, Project } from './project.ts'
import type { Documentation } from './documentation.ts'
import type { DarkElevationStyles } from './elevation.ts'
import { buttonAccessibleName, buttonDimensionValue, buttonDimensions, buttonFields, buttonIconVisible, buttonLabel, buttonParts,
  isButtonContract } from './button-contract.ts'

import { makeSegmentVersion } from './segmented-pattern.ts'
import { makeFilterDesignVersion, tagBehaviour } from './filter-tag-design.ts'
import { foundationTokenLabel } from './catalogue.ts'
import { publishedBinding, publishedDimension, textBinding as text } from './published-bindings.ts'
import { componentStateChoices, componentStateHas, componentStateKey, componentTypeDefinitions, isStandardComponentState,
  type ComponentBehaviour, type ComponentBehaviours, type ComponentType } from './component-states.ts'
export { componentTypes, type ComponentType } from './component-states.ts'
import { figmaTextInputId, inputBehaviourPart, inputOptionKeys, inputOptionValue, inputStates, inputVariants, makeTextInputVersion, parseInputShortcut,
  textInputFormat, type InputContractProperty, type InputFormat, type InputOption } from './text-input-design.ts'

export const figmaIconButtonId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-7-164'
const componentStateOrder = ['default', 'hover', 'focus', 'active', 'disabled', 'active + hover', 'active + focus']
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
  cssInteraction?: boolean
  variantStates?: Readonly<Record<string, readonly string[]>>
  persistentActive?: Readonly<Record<string, boolean>>
  variantBehaviours?: Readonly<Record<string, ComponentBehaviours>>
  inputReveal?: Readonly<Record<string, boolean>>
  inputConstraints?: Readonly<Record<string, ComponentBehaviours>>
  cellDetails?: Readonly<Record<string, ComponentCellDetails>>
  stateBehaviours?: Readonly<Record<string, string>>
  tagBehaviour?: 'label' | 'filter'
  inputFormat?: InputFormat
  inputVariants?: Readonly<Record<string, InputFormat>>
  inputOptionSelections?: Readonly<Record<string, readonly InputContractProperty[]>>
  inputFormatDefaults?: Readonly<Record<string, InputFormat>>
  removedInputCustomProperties?: Readonly<Record<string, readonly string[]>>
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
const stateName = componentStateKey

export function componentStateBehaviour(settings: ComponentEditorSettings, state: string) {
  const name = stateName(state)
  if (isStandardComponentState(name)) return name
  const behaviours = settings.stateBehaviours
  return behaviours && Object.hasOwn(behaviours, state) ? behaviours[state]! : name
}
export function showsComponentFocus(settings: ComponentEditorSettings, state: string, keyboardFocused = false) {
  const status = settings.parts.find(part => part.id === 'focus')?.status
  const behaviour = componentStateBehaviour(settings, state)
  return status !== 'na' && (status === 'provided' || componentStateHas(behaviour, 'focus') || componentStateHas(behaviour, 'focus visible') || keyboardFocused)
}

export function componentStateRows(settings: ComponentEditorSettings) {
  const order = settings.inputVariants ? inputStates.password.map(state => state.toLowerCase())
    : settings.inputFormat ? inputStates[settings.inputFormat].map(state => state.toLowerCase())
    : settings.tagBehaviour ? ['default', 'hover', 'focus', 'pressed', 'disabled'] : componentStateOrder
  const rank = (state: string) => {
    const index = order.indexOf(componentStateBehaviour(settings, state))
    return index === -1 ? order.length : index
  }
  return [...settings.states].sort((a, b) => rank(a) - rank(b))
}

function stateChoices(settings: ComponentEditorSettings, variant: string) {
  if (settings.type === 'Tag' && settings.cssInteraction) return ['Default', 'Hover', 'Focus', 'Focus visible', 'Pressed', 'Disabled']
  return componentStateChoices(settings.type, { inputFormat: settings.inputVariants?.[variant] ?? settings.inputFormat,
    behaviours: componentVariantBehaviours(settings, variant), reveal: settings.inputReveal?.[variant] !== false,
    persistent: hasPersistentActiveState(settings, variant) })
}

export function componentVariantBehaviours(settings: ComponentEditorSettings, variant: string): ComponentBehaviours {
  const has = (...states: string[]) => settings.states.some(state =>
    states.some(feature => componentStateHas(componentStateBehaviour(settings, state), feature)))
  const authored = settings.variantBehaviours?.[variant]
  const more = settings.tagBehaviour === 'filter' && tagIsMore(settings, variant)
  const defaults: ComponentBehaviours = settings.type === 'Tag' ? {
    selectable: settings.tagBehaviour === 'filter' && !more, disclosure: more,
    status: has('info', 'success', 'warning', 'error'),
  } : settings.type === 'Segment' ? { selectable: true }
    : settings.type === 'List Item' ? { actionable: has('hover', 'focus', 'pressed', 'disabled'),
      selectable: has('selected', 'unselected'), navigation: has('current'), async: has('loading') }
      : settings.type === 'Text Input' ? { validation: has('error', 'valid', 'invalid', 'validating'), readOnly: has('read-only') }
        : settings.type === 'Button' ? { async: has('loading', 'success', 'error') } : {}
  return { ...defaults, ...authored, ...settings.inputConstraints?.[variant] }
}

export function changeVariantBehaviour(version: ComponentVersion, variant: string, behaviour: ComponentBehaviour, enabled: boolean): ComponentVersion {
  const editor = openComponent(version)
  if (!editor.variants.includes(variant) || !(componentTypeDefinitions[editor.type].behaviours as readonly ComponentBehaviour[]).includes(behaviour)) return version
  const before = new Set(variantComponentStates(editor, variant))
  const previous = componentVariantBehaviours(editor, variant)
  const next = { ...editor, variantBehaviours: { ...editor.variantBehaviours, [variant]: { ...previous, [behaviour]: enabled } } }
  const targets = componentCells(next).filter(cell => cell.variant === variant && !before.has(cell.state) &&
    !Object.hasOwn(editor.cells, componentCellKey(cell)))
  return copyComponentCells(version, next, targets, cell => ({ ...cell, state: [...before][0]! }))
}

function tagIsMore(settings: ComponentEditorSettings, variant: string) {
  const kind = settings.cells[componentCellKey({ variant, size: settings.sizes[0]!, state: settings.states[0]! })]?.kind
  return kind?.kind === 'text' && kind.value === 'more'
}

function stateAppliesToVariant(settings: ComponentEditorSettings, state: string, variant: string) {
  const behaviour = componentStateBehaviour(settings, state)
  if (settings.tagBehaviour && componentStateHas(behaviour, 'disabled') && tagIsMore(settings, variant)) return false
  if (settings.type === 'Tag' && settings.tagBehaviour === 'label' && !settings.variantBehaviours?.[variant] &&
    ['hover', 'focus', 'pressed', 'disabled'].includes(behaviour)) return true
  // Custom legacy row names keep their stored cells until explicitly removed.
  return !isStandardComponentState(behaviour) || stateChoices(settings, variant).some(choice => stateName(choice) === behaviour)
}

export function variantComponentStates(settings: ComponentEditorSettings, variant: string) {
  return componentStateRows(settings).filter(state => stateAppliesToVariant(settings, state, variant))
}

export function catalogueStateLabels(settings: ComponentEditorSettings) {
  return [...new Set(settings.variants.flatMap(variant => [
    ...stateChoices(settings, variant),
    ...variantComponentStates(settings, variant).map(state => componentStateBehaviour(settings, state)),
  ]))]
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
  return componentStateHas(componentStateBehaviour(settings, state), 'active')
}

export function availableComponentStates(settings: ComponentEditorSettings, replacing?: string, variant?: string) {
  const names = new Set(settings.states.map(state => componentStateBehaviour(settings, state)))
  const choices = [...new Set((variant ? [variant] : settings.variants).flatMap(name =>
    stateChoices(settings, name).filter(state => stateAppliesToVariant(settings, state, name))))]
  return componentStateRows({ ...settings, states: choices.filter(state => !names.has(stateName(state)) &&
    (!replacing || !isActiveState(settings, state) || canRemoveComponentState(settings, replacing))) })
}

export function canRemoveComponentState(settings: ComponentEditorSettings, state: string) {
  return settings.variants.every(variant => variantComponentStates(settings, variant).some(other => other !== state))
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
    const { variantStates, tagBehaviour: _tagBehaviour, inputFormat: _inputFormat, ...settings } = version.editor
    if (variantStates) settings.states = [...new Set(settings.variants.flatMap(variant =>
      Object.hasOwn(variantStates, variant) ? variantStates[variant]! : settings.states))]
    if (version.structure.presentation === 'filter-tag' || String(settings.type) === 'Filter Tag') {
      return { ...settings, type: 'Tag', tagBehaviour: tagBehaviour(version) }
    }
    if (version.structure.presentation === 'text-input') {
      const existing = settings.parts.find(part => part.id === inputBehaviourPart)
      const parts = [...settings.parts.filter(part => part.id !== inputBehaviourPart),
        existing ?? { id: inputBehaviourPart, label: 'Behavior and constraints', properties: [] }]
      const inputReveal = Object.fromEntries(settings.variants.map(variant => {
        const id = componentCellKey({ variant, size: settings.sizes[0]!, state: settings.states[0]! })
        const binding = settings.cells[id]?.showVisibilityToggle ?? version.properties.showVisibilityToggle
        return [variant, binding?.kind !== 'text' || binding.value !== 'false']
      }))
      const inputConstraints = Object.fromEntries(settings.variants.map(variant => {
        const cell = settings.cells[componentCellKey({ variant, size: settings.sizes[0]!, state: settings.states[0]! })]
        const configured = (key: string) => {
          const binding = cell && Object.hasOwn(cell, key) ? cell[key] : version.properties[key]
          return binding?.kind === 'text' && binding.value === 'true'
        }
        const format = settings.inputVariants?.[variant] ?? textInputFormat(version)
        return [variant, { ...(configured('readOnly') ? { readOnly: true } : {}),
          ...(configured('required') || format === 'number' || format === 'colour' ? { validation: true } : {}) }]
      }))
      if (settings.inputVariants) return { ...settings, type: 'Text Input', parts, inputReveal, inputConstraints }
      const inputFormat = textInputFormat(version)
      return { ...settings, type: 'Text Input', inputFormat, parts, inputReveal, inputConstraints,
        states: settings.states.filter(state => inputFormat === 'password' ||
          (stateName(state) !== 'revealed' && (inputFormat !== 'search' || stateName(state) !== 'error'))) }
    }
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
  if (type === 'Text Input') return makeLocalTextInput(entityId, name, { colours: {}, spacing: {}, radii: {}, breakpoints: {} })
  const version: ComponentVersion = { id: '', entityId, number: '1.0', kind: 'component',
    contract: { purpose: ['Choice Control', 'Select', 'File Upload'].includes(type) ? 'input'
      : ['Button', 'Switch', 'Tab'].includes(type) ? 'action' : 'display', intendedUse: '', behaviour: [], accessibility: [] },
    properties: { label: { kind: 'text', value: name }, fill: { kind: 'text', value: type === 'Button' ? '' : '#fff' },
      text: { kind: 'text', value: type === 'Button' ? '' : '#14213a' }, padding: { kind: 'text', value: '12px' },
      radius: { kind: 'text', value: type === 'Avatar' || type === 'Badge' ? '999px' : '8px' },
      height: { kind: 'text', value: type === 'Badge' ? '24px' : '44px' },
      focus: { kind: 'text', value: type === 'Button' ? 'currentColor' : '#165872' } },
    structure: { element: ['Button', 'Switch', 'Choice Control', 'Select', 'Tab'].includes(type) ? 'button' : 'span', content: 'label',
      styles: { backgroundColor: 'fill', color: 'text', paddingInline: 'padding', borderRadius: 'radius', minHeight: 'height' } },
  }
  return { ...version, editor: { ...openComponent(version), type, parts: componentParts(type, version),
    variantBehaviours: type === 'Button' ? { Primary: { async: false } } : type === 'List Item'
      ? { Primary: { actionable: false, selectable: false, navigation: false, async: false } } : {},
  } }
}

export function makeLocalTextInput(entityId: string, label: string, foundations: Foundations): ComponentVersion {
  const version = makeTextInputVersion(entityId, label, foundations)
  return { ...version, editor: { ...version.editor!, variants: ['Text'], inputVariants: { Text: 'text' },
    variantBehaviours: { Text: { validation: false, readOnly: false } }, states: version.editor!.states.filter(state => state !== 'Error'),
    inputOptionSelections: { Text: [] }, inputFormatDefaults: { Text: 'text' } } }
}

export function selectedInputProperties(settings: ComponentEditorSettings, variant: string, format: InputFormat): readonly InputContractProperty[] {
  return settings.inputOptionSelections?.[variant] ?? inputOptionKeys(format)
}

export function addInputContractProperty(version: ComponentVersion, cell: ComponentCell, property: string): ComponentVersion {
  if (version.structure.presentation !== 'text-input') return version
  const editor = openComponent(version)
  const format = textInputFormat(selectedComponentVersion(version, cell))
  const properties = selectedInputProperties(editor, cell.variant, format)
  const hidden = editor.removedInputCustomProperties?.[cell.variant]
  if (hidden?.includes(property)) return { ...version, editor: { ...editor,
    removedInputCustomProperties: { ...editor.removedInputCustomProperties, [cell.variant]: hidden.filter(name => name !== property) },
  } }
  const builtIn = property === 'inputFormat' && editor.inputVariants ? property : inputOptionKeys(format).find(option => option === property)
  if (!builtIn || properties.includes(builtIn)) return version
  return { ...version, editor: { ...editor, inputOptionSelections: { ...editor.inputOptionSelections, [cell.variant]: [...properties, builtIn] },
    ...(builtIn === 'inputFormat' ? { inputFormatDefaults: { ...editor.inputFormatDefaults,
      [cell.variant]: editor.inputFormatDefaults?.[cell.variant] ?? format } } : {}),
  } }
}

export function removeInputContractProperty(version: ComponentVersion, cell: ComponentCell, property: string, foundations: Foundations): ComponentVersion {
  if (version.structure.presentation !== 'text-input') return version
  const editor = openComponent(version)
  const format = textInputFormat(selectedComponentVersion(version, cell))
  const shown = selectedInputProperties(editor, cell.variant, format)
  const builtIn = shown.find(option => option === property)
  const hidden = editor.removedInputCustomProperties?.[cell.variant] ?? []
  const custom = !builtIn && !hidden.includes(property) && editor.parts.find(part => part.id === inputBehaviourPart)?.properties.includes(property)
    ? editor.custom?.find(item => item.name === property) : undefined
  if (!builtIn && !custom) return version
  if (builtIn === 'inputFormat') {
    const importedDefault = version.entityId === figmaTextInputId && Object.hasOwn(inputVariants, cell.variant)
      ? inputVariants[cell.variant as keyof typeof inputVariants] : 'text'
    const reset = configureInputVariant(version, cell.variant, editor.inputFormatDefaults?.[cell.variant] ?? importedDefault, foundations)
    const settings = openComponent(reset)
    return { ...reset, editor: { ...settings,
      inputOptionSelections: { ...settings.inputOptionSelections, [cell.variant]: shown.filter(option => option !== builtIn) },
    } }
  }
  const fallback = builtIn ? makeTextInputVersion(version.entityId, '', foundations, format).properties[builtIn] : undefined
  const defaultValue = custom ? text(custom.kind === 'boolean' ? 'false' : custom.options?.[0] ?? '') : fallback
  const targets = storedComponentCells(editor).filter(item => item.variant === cell.variant).map(componentCellKey)
  const reset = replaceComponentBinding(version, editor, targets, property, defaultValue)
  const settings = openComponent(reset)
  return { ...reset, editor: { ...settings,
    ...(builtIn ? { inputOptionSelections: { ...settings.inputOptionSelections, [cell.variant]: shown.filter(option => option !== builtIn) } }
      : { removedInputCustomProperties: { ...settings.removedInputCustomProperties, [cell.variant]: [...hidden, property] } }),
  } }
}

export function configureInputVariant(version: ComponentVersion, variant: string, format: InputFormat, foundations: Foundations): ComponentVersion {
  const editor = openComponent(version)
  const previous = editor.inputVariants?.[variant]
  if (!previous || previous === format) return version
  const before = makeTextInputVersion(version.entityId, '', foundations, previous).properties
  const preset = makeTextInputVersion(version.entityId, '', foundations, format)
  const after = preset.properties
  const next = { ...editor, inputVariants: { ...editor.inputVariants, [variant]: format },
    states: [...new Set([...editor.states, ...inputStates[format]])],
    parts: editor.parts.map(part => ({ ...part, properties: [...new Set([
      ...part.properties, ...(preset.editor?.parts.find(item => item.id === part.id)?.properties ?? []),
    ])] })) }
  const root = baseComponentCell(next)
  const originalCells = new Set(componentCells(editor).map(componentCellKey))
  const cells = { ...editor.cells }
  let properties = version.properties
  for (const cell of componentCells(next)) {
    const id = componentCellKey(cell)
    if (cell.variant !== variant) continue
    const source = originalCells.has(id) || Object.hasOwn(cells, id) ? cell
      : { ...cell, state: variantComponentStates(editor, variant)[0]! }
    const current = selectedComponentVersion(version, source).properties
    const bindings: Record<string, PropertyValue> = { ...current, inputFormat: text(format) }
    for (const key of ['height', 'radius', 'padding', 'placeholder', 'example', 'helper', 'error', 'showCounter', 'maxLength', 'shortcutBorder', 'shortcutSurface']) {
      if (JSON.stringify(current[key]) !== JSON.stringify(before[key])) continue
      const nextBinding = after[key]
      if (nextBinding) bindings[key] = nextBinding
      else delete bindings[key]
    }
    cells[id] = snapshotCellBindings(bindings, properties)
  }
  if (root.variant === variant) {
    const rootId = componentCellKey(root)
    const rootBindings = cells[rootId]
    if (rootBindings) {
      properties = Object.fromEntries(Object.entries(rootBindings).filter((entry): entry is [string, PropertyValue] => entry[1] !== null))
      delete cells[rootId]
      for (const cell of storedComponentCells(next)) {
        const id = componentCellKey(cell)
        if (cell.variant !== variant && (originalCells.has(id) || Object.hasOwn(editor.cells, id))) {
          cells[id] = snapshotCellBindings(selectedComponentVersion(version, cell).properties, properties)
        }
      }
    }
  }
  return { ...version, properties, editor: { ...next, cells } }
}

export function makeTextInputFamily(entityId: string, label: string, foundations: Foundations,
  sources: Partial<Record<keyof typeof inputVariants, ComponentVersion>> = {}): ComponentVersion {
  const defaults = { Text: label, Textarea: 'Change rationale', Password: 'Password', Search: 'Search' }
  const names = Object.keys(inputVariants) as (keyof typeof inputVariants)[]
  const presets = names.map(name => {
    const format = inputVariants[name]
    const starter = makeTextInputVersion(entityId, defaults[name], foundations, format)
    const source = sources[name]
    return { name, format, starter, source, settings: source && openComponent(source) }
  })
  const primary = presets[0]!.starter
  const sizes = [...new Set(['M', ...presets.flatMap(entry => entry.settings?.sizes ?? [])])]
  const cells: Record<string, CellBindings> = {}
  const cellDetails: Record<string, ComponentCellDetails> = {}
  const readCell = (entry: typeof presets[number], size: string, state: string) => {
    const { settings, source, starter, format } = entry
    if (!source || !settings) return { properties: starter.properties, details: undefined }
    const variant = settings.variants[0]!
    const states = variantComponentStates(settings, variant)
    const oldCell = { variant, size: settings.sizes.includes(size) ? size : settings.sizes[0]!,
      state: states.find(value => componentStateBehaviour(settings, value) === state.toLowerCase()) ?? states[0]! }
    const selected = selectedComponentVersion(source, oldCell)
    const sourceFormat = textInputFormat(source)
    const native = source.structure.presentation === 'text-input'
    const defaults = native ? makeTextInputVersion(entityId, '', foundations, sourceFormat).properties
      : makeComponentVersion(entityId, '', 'Tag').properties
    const bindings = native && sourceFormat === format ? selected.properties :
      Object.fromEntries(Object.entries(selected.properties).filter(([key, binding]) =>
        (!Object.hasOwn(starter.properties, key) || JSON.stringify(binding) !== JSON.stringify(defaults[key])) &&
        !(key === 'label' && binding.kind === 'text' && binding.value === entry.name)))
    return { properties: { ...starter.properties, ...bindings, inputFormat: text(format) },
      details: settings.cellDetails?.[componentCellKey(oldCell)] }
  }
  const properties = readCell(presets[0]!, 'M', 'Default').properties
  for (const entry of presets) for (const size of sizes) for (const state of inputStates[entry.format]) {
    const key = componentCellKey({ variant: entry.name, size, state })
    const item = readCell(entry, size, state)
    if (entry.name !== 'Text' || size !== 'M' || state !== 'Default') cells[key] = snapshotCellBindings(item.properties, properties)
    if (item.details) cellDetails[key] = item.details
  }
  const parts = primary.editor!.parts.map(part => ({ ...part, properties: [...new Set(presets.flatMap(({ starter, settings }) =>
    [...(starter.editor?.parts.find(candidate => candidate.id === part.id)?.properties ?? []),
      ...(settings?.parts.find(candidate => candidate.id === part.id)?.properties ?? [])]))] }))
  return { ...primary, properties, contract: { purpose: 'input', intendedUse: 'Collect text, multiline text, passwords, or search queries.',
    behaviour: ['Password has a visibility control. Search can be cleared. Textarea accepts multiple lines.'],
    accessibility: ['Give each input an accessible name and associate any helper or error text.'] },
  editor: { ...primary.editor!, variants: names, inputVariants, inputFormatDefaults: inputVariants, sizes, states: inputStates.password, cells, cellDetails, parts,
    variantBehaviours: Object.fromEntries(names.map(name => [name, { validation: name !== 'Search', readOnly: false }])),
    custom: [{ name: 'showHelper', kind: 'boolean' }, { name: 'showCounter', kind: 'boolean' }] } }
}

export function changeTextInputFormat(version: ComponentVersion, format: InputFormat, foundations?: Foundations): ComponentVersion {
  if (version.structure.presentation !== 'text-input' || !version.editor || textInputFormat(version) === format) return version
  const properties: Record<string, PropertyValue> = { ...version.properties, inputFormat: text(format) }
  const previous = textInputFormat(version)
  if (foundations && (format === 'search' || previous === 'search')) {
    const before = makeTextInputVersion(version.entityId, '', foundations, previous).properties
    const after = makeTextInputVersion(version.entityId, '', foundations, format).properties
    for (const key of ['radius', 'padding', 'placeholder', 'example', 'shortcutBorder', 'shortcutSurface']) {
      if (after[key] && (properties[key] === undefined || JSON.stringify(properties[key]) === JSON.stringify(before[key]))) properties[key] = after[key]
    }
  }
  const states = [...new Set([...version.editor.states, ...inputStates[format].filter(state =>
    !inputStates[previous].some(prior => prior === state))])]
  return { ...version, properties, editor: { ...version.editor, states } }
}

export function makeIconButtonVersion(entityId: string, foundations: Foundations): ComponentVersion {
  const base = makeComponentVersion(entityId, 'Search')
  const colour = (path: string, fallback: string) => publishedBinding(foundations, 'colours', [path]) ?? text(fallback)
  const variants = ['Ghost', 'Secondary']
  const states = ['Default', 'Hover', 'Focus', 'Disabled']
  const icons = Object.keys(foundations.icons ?? {})
  const icon = ['search', 'icon-search'].map(name => icons.filter(id => foundationTokenLabel('icons', id).toLowerCase() === name))
    .find(matches => matches.length === 1)?.[0]
  const surface = colour('bg/subtle', '#f5f0e8')
  const cells = Object.fromEntries(variants.flatMap(variant => states.flatMap(state => {
    if (variant === 'Ghost' && (state === 'Default' || state === 'Focus')) return []
    const disabled = state === 'Disabled'
    const fill = variant === 'Secondary' && (state === 'Hover' || disabled) ? colour('bg/disabled', '#ebe4d8')
      : disabled ? text('transparent') : surface
    return [[componentCellKey({ variant, size: 'M', state }), { fill,
      ...(disabled ? { iconColour: colour('text/disabled', '#8e8473') } : {}) }]]
  })))
  return { ...base, properties: {
    ...base.properties, showIcon: text('true'), ...(icon ? { icon: text(icon) } : {}),
    fill: text('transparent'), iconColour: colour('icon/default', '#14213a'), iconSize: text('20'),
    padding: text('0px'), paddingBlock: text('0px'), radius: text('999px'), focus: colour('border/focus', '#2b8ca3'),
    focusWidth: text('3px'), height: publishedDimension(foundations, 'sizes', ['control/m', 'control/medium'], 44), alignment: text('center'),
  }, structure: { ...base.structure, styles: { ...base.structure.styles, width: 'height', justifyContent: 'alignment' } },
  editor: { ...openComponent(base), variants, states, cells, parts: openComponent(base).parts.map(part =>
    part.id === 'label' ? { ...part, status: 'na', reason: 'The icon is the visible label.' } : part) } }
}

export function changeTagBehaviour(version: ComponentVersion, behaviour: 'label' | 'filter', published: Foundations): ComponentVersion {
  const current = openComponent(version)
  if (current.type !== 'Tag' || tagBehaviour(version) === behaviour) return version
  if (version.structure.presentation === 'filter-tag') {
    return { ...version, structure: { ...version.structure, tagBehaviour: behaviour },
      contract: { ...version.contract, purpose: behaviour === 'filter' ? 'selection' : 'display' } }
  }
  const labelKey = version.structure.content ?? 'label'
  const label = version.properties[labelKey]
  const template = makeFilterDesignVersion(version.entityId, label?.kind === 'text' ? label.value : 'Tag', published, false)
  const preset = openComponent(template)
  const starter = current.variants.join() === 'Primary' && current.sizes.join() === 'M' && current.states.join() === 'Default'
    && Object.keys(current.cells).length === 0 && Object.keys(current.cellDetails ?? {}).length === 0
  const merge = (base: readonly string[], additions: readonly string[]) => [...new Set([...base, ...additions])]
  const originalDefaults = makeComponentVersion(version.entityId, '', 'Tag').properties
  const mappedProperties: Record<string, PropertyValue> = {
    ...Object.fromEntries(Object.entries(version.properties).filter(([key, value]) => !Object.hasOwn(template.properties, key)
      || JSON.stringify(value) !== JSON.stringify(originalDefaults[key]))),
    label: label ?? template.properties.label!,
  }
  const addBinding = (name: string, field: string) => {
    const key = version.structure.styles[field]
    const property = key ? version.properties[key] : undefined
    if (key && property && JSON.stringify(property) !== JSON.stringify(originalDefaults[key])) mappedProperties[name] = property
  }
  addBinding('ink', 'color')
  addBinding('surface', 'backgroundColor')
  const parts = preset.parts.map(part => {
    const previous = current.parts.find(item => item.id === part.id)
    return previous ? { ...previous, ...part, properties: merge(part.properties, previous.properties) } : part
  })
  return { ...version, structure: template.structure, properties: { ...template.properties, ...mappedProperties },
    contract: { ...version.contract, purpose: template.contract.purpose },
    editor: { ...current, type: 'Tag', tagBehaviour: 'filter',
      variants: starter ? preset.variants : merge(current.variants, preset.variants), sizes: starter ? preset.sizes : merge(current.sizes, preset.sizes),
      states: starter ? preset.states : merge(current.states, preset.states), cells: { ...preset.cells, ...current.cells },
      parts: [...parts, ...current.parts.filter(part => !parts.some(item => item.id === part.id))],
      custom: [...(current.custom ?? []), ...(preset.custom ?? []).filter(item => !current.custom?.some(old => old.name === item.name))],
    } }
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
  return replaceComponentBinding(version, editor, editCellKeys(editor, cell, scope), key, value)
}

function replaceComponentBinding(version: ComponentVersion, editor: ComponentEditorSettings, targets: readonly string[],
  key: string, value: PropertyValue | undefined): ComponentVersion {
  const base = componentCellKey(baseComponentCell(editor))
  const cells = { ...editor.cells }
  for (const id of targets) if (id !== base) cells[id] = { ...cells[id], [key]: value ?? null }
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
  const properties = { ...version.properties }
  if (value === undefined) delete properties[key]
  else properties[key] = value
  return { ...version, properties, editor: { ...editor, cells } }
}

export function changeInputOption(version: ComponentVersion, cell: ComponentCell, key: InputOption, value: string): ComponentVersion {
  if (version.structure.presentation !== 'text-input') return version
  return openComponent(version).sizes.reduce((next, size) =>
    changeComponentBinding(next, { ...cell, size }, key, text(value), 'variant'), version)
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
  if (axis === 'states' && isStandardComponentState(stateName(label)) &&
    !availableComponentStates(editor, undefined, cell.variant).some(state => stateName(state) === stateName(label))) return version
  const next = { ...editor, [axis]: [...editor[axis], label] }
  if (axis === 'variants' && options.persistentActive && editor.type === 'Button') {
    next.persistentActive = { ...editor.persistentActive, [label]: true }
  }
  if (axis === 'variants' && editor.inputVariants) next.inputVariants = { ...editor.inputVariants, [label]: editor.inputVariants[cell.variant]! }
  if (axis === 'variants') next.variantBehaviours = { ...editor.variantBehaviours,
    [label]: componentVariantBehaviours(editor, cell.variant) }
  if (axis === 'variants' && editor.inputOptionSelections?.[cell.variant]) {
    next.inputOptionSelections = { ...editor.inputOptionSelections, [label]: editor.inputOptionSelections[cell.variant]! }
  }
  if (axis === 'variants' && editor.inputFormatDefaults?.[cell.variant]) {
    next.inputFormatDefaults = { ...editor.inputFormatDefaults, [label]: editor.inputFormatDefaults[cell.variant]! }
  }
  if (axis === 'variants' && editor.removedInputCustomProperties?.[cell.variant]) {
    next.removedInputCustomProperties = { ...editor.removedInputCustomProperties, [label]: editor.removedInputCustomProperties[cell.variant]! }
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
    if (editor.inputVariants) return { ...target, variant: cell.variant }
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
    if (editor.variantBehaviours) next.variantBehaviours = Object.fromEntries(Object.entries(editor.variantBehaviours).filter(([key]) => key !== name))
    if (editor.inputVariants) next.inputVariants = Object.fromEntries(Object.entries(editor.inputVariants).filter(([key]) => key !== name))
    if (editor.inputOptionSelections) next.inputOptionSelections = Object.fromEntries(Object.entries(editor.inputOptionSelections).filter(([key]) => key !== name))
    if (editor.inputFormatDefaults) next.inputFormatDefaults = Object.fromEntries(Object.entries(editor.inputFormatDefaults).filter(([key]) => key !== name))
    if (editor.removedInputCustomProperties) next.removedInputCustomProperties = Object.fromEntries(Object.entries(editor.removedInputCustomProperties).filter(([key]) => key !== name))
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
    if (editor.variantBehaviours) next.variantBehaviours = Object.fromEntries(Object.entries(editor.variantBehaviours).map(([key, value]) => [key === previous ? label : key, value]))
    if (editor.inputVariants) next.inputVariants = Object.fromEntries(Object.entries(editor.inputVariants).map(([key, value]) => [key === previous ? label : key, value]))
    if (editor.inputOptionSelections) next.inputOptionSelections = Object.fromEntries(Object.entries(editor.inputOptionSelections).map(([key, value]) =>
      [key === previous ? label : key, value]))
    if (editor.inputFormatDefaults) next.inputFormatDefaults = Object.fromEntries(Object.entries(editor.inputFormatDefaults).map(([key, value]) =>
      [key === previous ? label : key, value]))
    if (editor.removedInputCustomProperties) next.removedInputCustomProperties = Object.fromEntries(Object.entries(editor.removedInputCustomProperties).map(([key, value]) =>
      [key === previous ? label : key, value]))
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
  return kind === 'text' ? [] : listFoundationOptions(foundations, kind).flatMap(({ token, value }) =>
    value !== undefined && (kind !== 'colours' || !primitiveShadeParts(token) || Object.hasOwn(bindings, token))
      ? [[token, value] as [string, typeof value]] : [])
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
  if (selected.structure.presentation === 'text-input' && textInputFormat(selected) === 'search') {
    const raw = inputOptionValue('shortcut', values.shortcut, 'search').trim()
    const shortcut = parseInputShortcut(raw)
    const otherVariant = shortcut && editor.inputVariants && Object.entries(editor.inputVariants).some(([variant, format]) => {
      if (variant === cell.variant || format !== 'search') return false
      const other = selectedComponentVersion(version, { variant, size: cell.size, state: variantComponentStates(editor, variant)[0]! })
      const property = other.properties.shortcut
      const binding = parseInputShortcut(inputOptionValue('shortcut', property?.kind === 'text' ? property.value : undefined, 'search'))
      return binding?.mac === shortcut.mac || binding?.other === shortcut.other
    })
    const message = raw && !shortcut ? 'Enter a valid key combination.'
      : otherVariant ? 'Another Search variant uses this shortcut.'
        : shortcut && (shortcut.mac === 'Meta+K' || shortcut.mac === 'Control+K' || shortcut.other === 'Control+K')
          ? 'This overlaps with Polaris workspace search.' : undefined
    if (message) checks.push({ id: id + ':shortcut', label: 'Focus shortcut', result: 'warning', value: message,
      fix: { partId: inputBehaviourPart, property: 'shortcut' } })
  }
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
      const result = componentStateHas(state, 'disabled') ? 'info' : ratio === undefined ? 'pending'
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
  if (button && !provided('label') && buttonIconVisible(selected) && !iconVisible) checks.push({
    id: id + ':missing-icon', label: 'Icon binding', result: 'warning', value: 'Choose a published icon',
    fix: { partId: 'icon', property: 'icon' },
  })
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

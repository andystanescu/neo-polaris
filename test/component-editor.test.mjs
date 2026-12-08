import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addComponentAxis, addInputContractProperty, availableComponentStates, changeComponentBinding, changeComponentCellDetails, changeVariantBehaviour,
  changeInputOption, configureInputVariant, makeTextInputFamily, removeInputContractProperty, selectedInputProperties,
  changePersistentActiveState, componentCellKey, componentCells, componentChecks, componentStateBehaviour, componentStateLabel, componentStateRows, firstComponentCell,
  componentTypes, figmaIconButtonId, hasPersistentActiveState, makeComponentVersion, makeIconButtonVersion, openComponent, publishedBindingOptions, removeComponentAxis, renameComponentAxis,
  selectedComponentVersion, showsComponentFocus, variantComponentStates } from '../src/domain/component-editor.ts'
import { phaseOneProject } from '../src/fixtures/phase-one.ts'
import { buttonAccessibleName, buttonColourOptions } from '../src/domain/button-contract.ts'
import { resolveComposition } from '../src/domain/composition.ts'
import { compositionReactDownload } from '../src/domain/react-export.ts'
import { componentStateKey, matchingPreviewState } from '../src/domain/component-states.ts'

test('locally authored inputs can add built-in properties and configure a variant without changing its siblings', () => {
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  let version = makeComponentVersion('local-input', 'Local input', 'Text Input')
  const text = firstComponentCell(openComponent(version))
  assert.deepEqual(openComponent(version).variants, ['Text'])
  assert.deepEqual(selectedInputProperties(openComponent(version), 'Text', 'text'), [])
  const password = { ...text, variant: 'Password' }
  version = addComponentAxis(version, text, 'variants', password.variant)
  version = addInputContractProperty(version, password, 'inputFormat')
  version = configureInputVariant(version, password.variant, 'password', foundations)
  version = addInputContractProperty(version, password, 'startMasked')
  version = changeInputOption(version, password, 'startMasked', 'false')
  assert.deepEqual(selectedInputProperties(openComponent(version), 'Password', 'password'), ['inputFormat', 'startMasked'])
  assert.ok(variantComponentStates(openComponent(version), 'Password').includes('Revealed'))
  assert.equal(variantComponentStates(openComponent(version), 'Text').includes('Revealed'), false)
  assert.equal(selectedComponentVersion(version, { ...password, state: 'Focus' }).properties.startMasked.value, 'false')
  assert.equal(selectedComponentVersion(version, text).properties.startMasked, undefined)
  version = configureInputVariant(version, 'Text', 'textarea', foundations)
  assert.equal(selectedComponentVersion(version, text).properties.height.value, '112px')
  assert.equal(selectedComponentVersion(version, password).properties.height.value, '44px')
  assert.equal(selectedComponentVersion(version, password).properties.inputFormat.value, 'password')
  assert.deepEqual(variantComponentStates(openComponent(version), 'Text'), ['Default', 'Focus', 'Filled', 'Disabled'])
  version = renameComponentAxis(version, 'variants', 'Password', 'Secret')
  assert.deepEqual(selectedInputProperties(openComponent(version), 'Secret', 'password'), ['inputFormat', 'startMasked'])
})

test('removing behavior restores defaults in every size and state of just one variant', () => {
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  let version = makeTextInputFamily('field', 'Name', foundations)
  const text = { variant: 'Text', size: 'M', state: 'Default' }
  const textarea = { ...text, variant: 'Textarea' }
  version = addComponentAxis(version, textarea, 'sizes', 'Large')
  version = changeInputOption(version, text, 'required', 'true')
  version = changeInputOption(version, textarea, 'required', 'true')
  version = changeInputOption(version, textarea, 'maxLength', '40')
  version = removeInputContractProperty(version, { ...text, state: 'Focus', size: 'Large' }, 'required', foundations)
  version = removeInputContractProperty(version, textarea, 'maxLength', foundations)
  for (const cell of componentCells(openComponent(version))) {
    const properties = selectedComponentVersion(version, cell).properties
    if (cell.variant === 'Text') assert.equal(properties.required, undefined)
    if (cell.variant === 'Textarea') {
      assert.equal(properties.required.value, 'true')
      assert.equal(properties.maxLength.value, '280')
    }
  }
  assert.ok(!selectedInputProperties(openComponent(version), 'Text', 'text').includes('required'))
  assert.ok(selectedInputProperties(openComponent(version), 'Textarea', 'textarea').includes('required'))
  assert.ok(!selectedInputProperties(openComponent(version), 'Textarea', 'textarea').includes('maxLength'))
  const readded = addInputContractProperty(version, textarea, 'maxLength')
  assert.equal(selectedComponentVersion(readded, textarea).properties.maxLength.value, '280')
})

test('removing Input type restores the variant preset and removing a custom property preserves siblings', () => {
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  let version = makeTextInputFamily('family', 'Name', foundations)
  const search = { variant: 'Search', size: 'M', state: 'Default' }
  const text = { ...search, variant: 'Text' }
  version = addInputContractProperty(version, search, 'inputFormat')
  version = configureInputVariant(version, 'Search', 'password', foundations)
  version = renameComponentAxis(version, 'variants', 'Search', 'Find')
  const find = { ...search, variant: 'Find' }
  version = removeInputContractProperty(version, find, 'inputFormat', foundations)
  assert.equal(selectedComponentVersion(version, find).properties.inputFormat.value, 'search')
  const settings = openComponent(version)
  version = { ...version, editor: { ...settings,
    parts: settings.parts.map(part => part.id === 'input-behaviour' ? { ...part, properties: ['submitWith'] } : part),
    custom: [...settings.custom, { name: 'submitWith', kind: 'choice', options: ['Enter', 'Space'] }],
  } }
  version = changeComponentBinding(version, text, 'submitWith', { kind: 'text', value: 'Space' }, 'variant')
  version = changeComponentBinding(version, find, 'submitWith', { kind: 'text', value: 'Space' }, 'variant')
  version = removeInputContractProperty(version, find, 'submitWith', foundations)
  assert.equal(selectedComponentVersion(version, find).properties.submitWith.value, 'Enter')
  assert.equal(selectedComponentVersion(version, text).properties.submitWith.value, 'Space')
  assert.deepEqual(openComponent(version).removedInputCustomProperties.Find, ['submitWith'])
  assert.deepEqual(openComponent(addInputContractProperty(version, find, 'submitWith')).removedInputCustomProperties.Find, [])
})

test('new matrix cells copy the selected cell and keep later edits isolated', () => {
  const initial = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(initial))
  const primary = { kind: 'text', value: 'Primary' }
  const hover = { ...base, state: 'Hover' }
  const secondary = { kind: 'text', value: 'Alternative' }
  const version = addComponentAxis(changeComponentBinding(initial, base, 'label', primary), base, 'states', 'Hover')
  const changed = changeComponentBinding(version, base, 'label', secondary)
  assert.deepEqual(selectedComponentVersion(changed, hover).properties.label, primary)
  assert.deepEqual(selectedComponentVersion(changed, base).properties.label, secondary)
  assert.equal(addComponentAxis(changed, base, 'states', 'hover'), changed)
  const withOffset = changeComponentBinding(changed, base, 'focusOffset', { kind: 'text', value: '3px' })
  assert.equal(selectedComponentVersion(withOffset, hover).properties.focusOffset, undefined)
  const hoverOnly = changeComponentCellDetails(withOffset, hover, { iconPosition: 'Trailing', parts: { focus: { status: 'na' } } })
  assert.equal(openComponent(selectedComponentVersion(hoverOnly, base)).iconPosition, 'Leading')
  assert.equal(openComponent(selectedComponentVersion(hoverOnly, hover)).iconPosition, 'Trailing')
  assert.ok(!componentChecks(hoverOnly, hover, phaseOneProject.foundations, {}).some(check => check.label === 'Required parts'))
  assert.ok(!componentChecks(hoverOnly, base, phaseOneProject.foundations, {}).some(check => check.label === 'Required parts'))
})

test('explicitly enabled focus appears outside the Focus state and disabled focus needs no reason', () => {
  const initial = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(initial))
  let version = addComponentAxis(initial, base, 'states', 'Hover')
  version = addComponentAxis(version, base, 'states', 'Focus')
  const hover = { ...base, state: 'Hover' }
  const focus = { ...base, state: 'Focus' }
  const settings = cell => openComponent(selectedComponentVersion(version, cell))
  assert.equal(showsComponentFocus(settings(base), base.state), false)
  assert.equal(showsComponentFocus(settings(base), base.state, true), true)
  assert.equal(showsComponentFocus(settings(focus), focus.state), true)
  version = changeComponentCellDetails(version, hover, { parts: { focus: { status: 'provided' } } })
  version = changeComponentCellDetails(version, focus, { parts: { focus: { status: 'na' } } })
  assert.equal(showsComponentFocus(settings(hover), hover.state), true)
  assert.equal(showsComponentFocus(settings(focus), focus.state, true), false)
  const checks = cell => componentChecks(version, cell, phaseOneProject.foundations, {})
  assert.ok(checks(hover).some(check => check.label.startsWith('Focus ring on surface')))
  assert.ok(!checks(focus).some(check => check.fix?.partId === 'focus' || check.label.startsWith('Focus ring on surface')))
})

test('removing the first state or variant preserves surviving values and discards the removed cell details', () => {
  let version = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(version))
  const hover = { ...base, state: 'Hover' }
  const quiet = { ...hover, variant: 'Quiet' }
  version = addComponentAxis(version, base, 'states', hover.state)
  version = addComponentAxis(version, hover, 'variants', quiet.variant)
  version = changeComponentBinding(version, base, 'focusOffset', { kind: 'text', value: '3px' })
  version = changeComponentBinding(version, hover, 'label', { kind: 'text', value: 'Hover' })
  version = changeComponentBinding(version, quiet, 'label', { kind: 'text', value: 'Quiet hover' })
  version = changeComponentCellDetails(version, base, { iconPosition: 'Trailing' })
  version = changeComponentCellDetails(version, quiet, { parts: { icon: { status: 'na' } } })
  const withoutDefault = removeComponentAxis(version, 'states', base.state)
  assert.equal(withoutDefault.properties.label.value, 'Hover')
  assert.equal(withoutDefault.properties.focusOffset, undefined)
  assert.equal(openComponent(withoutDefault).cellDetails[componentCellKey(base)], undefined)
  const withoutPrimary = removeComponentAxis(withoutDefault, 'variants', base.variant)
  assert.deepEqual(firstComponentCell(openComponent(withoutPrimary)), quiet)
  assert.equal(withoutPrimary.properties.label.value, 'Quiet hover')
  assert.equal(openComponent(selectedComponentVersion(withoutPrimary, quiet)).parts.find(part => part.id === 'icon').status, 'na')
  assert.equal(removeComponentAxis(withoutPrimary, 'states', hover.state), withoutPrimary)
  const readded = addComponentAxis(withoutDefault, hover, 'states', base.state)
  assert.equal(openComponent(selectedComponentVersion(readded, base)).iconPosition, 'Leading')
})

test('a new size copies each matching variant and state from the selected size', () => {
  let version = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(version))
  version = addComponentAxis(version, base, 'variants', 'Secondary')
  version = addComponentAxis(version, base, 'states', 'Hover')
  version = addComponentAxis(version, base, 'sizes', 'S')
  const smallCells = ['Primary', 'Secondary'].flatMap(variant => ['Default', 'Hover'].map(state => ({ variant, state, size: 'S' })))
  for (const [index, cell] of smallCells.entries()) {
    version = changeComponentBinding(version, cell, 'label', { kind: 'text', value: `${cell.variant} ${cell.state}` })
    version = changeComponentBinding(version, cell, 'height', { kind: 'text', value: `${32 + index}px` })
    if (cell.state === 'Hover') version = changeComponentCellDetails(version, cell, { iconPosition: 'Trailing' })
    if (cell.variant === 'Secondary') version = changeComponentCellDetails(version, cell, { parts: { focus: { status: 'na' } } })
  }

  const copied = addComponentAxis(version, smallCells[3], 'sizes', 'L')
  for (const source of smallCells) {
    const target = { ...source, size: 'L' }
    const original = selectedComponentVersion(version, source)
    const duplicate = selectedComponentVersion(copied, target)
    assert.deepEqual(duplicate.properties, original.properties)
    assert.deepEqual(duplicate.editor.parts, original.editor.parts)
    assert.equal(duplicate.editor.iconPosition, original.editor.iconPosition)
  }

  const edited = changeComponentBinding(copied, { ...smallCells[0], size: 'L' }, 'height', { kind: 'text', value: '56px' })
  assert.equal(selectedComponentVersion(edited, smallCells[0]).properties.height.value, '32px')
  assert.equal(selectedComponentVersion(edited, base).properties.height.value, '44px')
})

test('removing sizes preserves the bindings and settings of the other sizes', () => {
  const initial = makeComponentVersion('component-example', 'Example')
  const medium = firstComponentCell(openComponent(initial))
  const small = { ...medium, size: 'S' }
  const large = { ...medium, size: 'L' }
  const withSmall = addComponentAxis(initial, medium, 'sizes', small.size)
  const withLarge = addComponentAxis(withSmall, medium, 'sizes', large.size)
  const smallHeight = changeComponentBinding(withLarge, small, 'height', { kind: 'text', value: '32px' })
  const largeHeight = changeComponentBinding(smallHeight, large, 'height', { kind: 'text', value: '56px' })
  const edited = changeComponentCellDetails(largeHeight, large, { iconPosition: 'Trailing' })

  const withoutMedium = removeComponentAxis(edited, 'sizes', medium.size)
  assert.deepEqual(openComponent(withoutMedium).sizes, ['S', 'L'])
  assert.equal(withoutMedium.properties.height.value, '32px')
  assert.equal(selectedComponentVersion(withoutMedium, large).properties.height.value, '56px')
  assert.equal(openComponent(selectedComponentVersion(withoutMedium, large)).iconPosition, 'Trailing')

  const withoutLarge = removeComponentAxis(withoutMedium, 'sizes', large.size)
  assert.deepEqual(openComponent(withoutLarge).sizes, ['S'])
  assert.equal(withoutLarge.properties.height.value, '32px')
  assert.equal(removeComponentAxis(withoutLarge, 'sizes', small.size), withoutLarge)
})

test('renaming matrix axes preserves bindings, part settings, warning acknowledgements and state behaviour', () => {
  let version = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(version))
  version = addComponentAxis(version, base, 'states', 'Focus')
  version = addComponentAxis(version, base, 'variants', 'Secondary')
  version = addComponentAxis(version, base, 'sizes', 'L')
  const existing = { ...base, state: 'Focus', size: 'L' }
  const oldKey = componentCellKey(existing)
  version = changeComponentBinding(version, existing, 'label', { kind: 'text', value: 'Focus label' })
  version = changeComponentCellDetails(version, existing, { iconPosition: 'Trailing', parts: { icon: { status: 'na' } } })
  const acknowledgement = { signature: 'original signature', reason: 'Reviewed' }
  version = { ...version, editor: { ...openComponent(version), accepted: { [oldKey + ':Label on fill:light']: acknowledgement } } }
  assert.equal(renameComponentAxis(version, 'variants', 'Primary', 'secondary'), version)
  assert.equal(renameComponentAxis(version, 'sizes', 'L', '   '), version)
  version = renameComponentAxis(version, 'states', 'Focus', 'Keyboard')
  version = renameComponentAxis(version, 'variants', 'Primary', 'Main')
  version = renameComponentAxis(version, 'sizes', 'L', 'Large')
  const renamed = { variant: 'Main', size: 'Large', state: 'Keyboard' }
  const settings = openComponent(version)
  const effective = selectedComponentVersion(version, renamed)
  assert.deepEqual(settings.variants, ['Main', 'Secondary'])
  assert.deepEqual(settings.sizes, [base.size, 'Large'])
  assert.deepEqual(settings.states, [base.state, 'Keyboard'])
  assert.equal(componentStateBehaviour(settings, renamed.state), 'focus')
  assert.equal(effective.properties.label.value, 'Focus label')
  assert.equal(effective.editor.iconPosition, 'Trailing')
  assert.equal(effective.editor.parts.find(part => part.id === 'icon').status, 'na')
  assert.equal(settings.cells[oldKey], undefined)
  assert.equal(settings.accepted[componentCellKey(renamed) + ':Label on fill:light'], acknowledgement)
  assert.equal(selectedComponentVersion(version, { ...renamed, variant: 'Secondary' }).properties.label.value, 'Example')
  assert.ok(componentChecks(version, renamed, phaseOneProject.foundations, {}).some(check => check.label.startsWith('Focus ring')))
  const removed = removeComponentAxis(version, 'states', 'Keyboard')
  const readded = addComponentAxis(removed, firstComponentCell(openComponent(removed)), 'states', 'Keyboard')
  assert.equal(componentStateBehaviour(openComponent(readded), 'Keyboard'), 'keyboard')
})

test('the state picker offers unused states and a replacement follows its new name', () => {
  const initial = makeComponentVersion('state-picker', 'Continue')
  const base = firstComponentCell(openComponent(initial))
  const version = addComponentAxis(initial, base, 'states', 'focus')
  assert.deepEqual(availableComponentStates(openComponent(version)).filter(state =>
    ['Hover', 'Focus', 'Disabled', 'Pressed'].includes(state)), ['Hover', 'Disabled', 'Pressed'])
  const focus = { ...base, state: 'focus' }
  const binding = { kind: 'text', value: 'Continue with focus' }
  const withBinding = changeComponentBinding(version, focus, 'label', binding)
  const changed = renameComponentAxis(withBinding, 'states', 'focus', 'Pressed')
  assert.equal(componentStateBehaviour(openComponent(changed), 'Pressed'), 'pressed')
  assert.deepEqual(selectedComponentVersion(changed, { ...base, state: 'Pressed' }).properties.label, binding)
  assert.deepEqual(availableComponentStates(openComponent(changed)).filter(state =>
    ['Hover', 'Focus', 'Disabled', 'Pressed'].includes(state)), ['Hover', 'Focus', 'Disabled'])
})

test('state choices are type-specific and a combined state matches selection and keyboard focus together', () => {
  const segment = makeComponentVersion('new-segment', 'Segment', 'Segment')
  const base = firstComponentCell(openComponent(segment))
  const available = availableComponentStates(openComponent(segment))
  assert.ok(available.includes('Selected + Focus visible'))
  assert.ok(available.includes('Selected + Disabled'))
  assert.ok(!available.includes('Masked'))
  assert.ok(!available.includes('On'))
  const states = ['Selected', 'Focus', 'Focus visible', 'Selected + Focus visible']
  const version = states.reduce((current, state) => addComponentAxis(current, base, 'states', state), segment)
  assert.equal(addComponentAxis(version, base, 'states', 'Focus visible + Selected'), version)
  assert.ok(showsComponentFocus(openComponent(version), 'Selected + Focus visible'))
  const candidates = states.map(name => ({ name, behaviour: componentStateKey(name) }))
  assert.equal(matchingPreviewState(candidates, new Set(['selected', 'focus', 'focus visible'])), 'Selected + Focus visible')
  assert.equal(matchingPreviewState(candidates, new Set(['selected', 'focus'])), 'Focus')
  assert.equal(matchingPreviewState(candidates, new Set(['selected'])), 'Selected')
  const input = makeComponentVersion('new-input', 'Text', 'Text Input')
  assert.ok(!availableComponentStates(openComponent(input)).includes('Filled + Invalid + Focus visible'))
  const validating = changeVariantBehaviour(input, 'Text', 'validation', true)
  assert.ok(availableComponentStates(openComponent(validating)).includes('Filled + Invalid + Focus visible'))
  assert.ok(!availableComponentStates(openComponent(input)).includes('Selected'))
  const toggle = makeComponentVersion('new-switch', 'Switch', 'Switch')
  assert.ok(availableComponentStates(openComponent(toggle)).includes('On + Disabled'))
})

test('variant capabilities gate states across the catalog and preserve dormant cell edits', () => {
  assert.equal(componentTypes.length, 18)
  for (const type of componentTypes) {
    const version = makeComponentVersion('test-' + type, type, type)
    assert.ok(firstComponentCell(openComponent(version)).state)
    assert.ok(!availableComponentStates(openComponent(version)).includes('Disabled + Pressed'))
  }
  let version = makeComponentVersion('row', 'Example row', 'List Item')
  const primary = firstComponentCell(openComponent(version))
  version = addComponentAxis(version, primary, 'variants', 'Another row')
  assert.ok(!availableComponentStates(openComponent(version), undefined, primary.variant).includes('Selected + Focus visible'))
  version = changeVariantBehaviour(version, primary.variant, 'selectable', true)
  const state = 'Selected + Focus visible'
  assert.ok(availableComponentStates(openComponent(version), undefined, primary.variant).includes(state))
  assert.ok(!availableComponentStates(openComponent(version), undefined, 'Another row').includes(state))
  version = addComponentAxis(version, primary, 'states', state)
  const combined = { ...primary, state }
  const label = { kind: 'text', value: 'Keep me' }
  version = changeComponentBinding(version, combined, 'label', label)
  version = changeVariantBehaviour(version, primary.variant, 'selectable', false)
  assert.ok(!variantComponentStates(openComponent(version), primary.variant).includes(state))
  version = changeVariantBehaviour(version, primary.variant, 'selectable', true)
  assert.deepEqual(selectedComponentVersion(version, combined).properties.label, label)
  let choice = makeComponentVersion('choice-control', 'Choice', 'Choice Control')
  const variant = firstComponentCell(openComponent(choice)).variant
  choice = changeVariantBehaviour(choice, variant, 'mixed', true)
  assert.ok(availableComponentStates(openComponent(choice)).includes('Mixed'))
  choice = changeVariantBehaviour(choice, variant, 'radio', true)
  assert.ok(!availableComponentStates(openComponent(choice)).includes('Mixed'))
  assert.ok(!availableComponentStates(openComponent(choice)).includes('Checked'))
  assert.ok(availableComponentStates(openComponent(choice)).includes('Selected'))
})
test('shared state rows are ordered and active cells follow variant eligibility', () => {
  const initial = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(initial))
  assert.ok(!availableComponentStates(openComponent(initial)).includes('Active + Hover'))
  assert.equal(addComponentAxis(initial, base, 'states', 'Active + Focus'), initial)
  let version = addComponentAxis(initial, base, 'variants', 'Toggle', { persistentActive: true })
  version = addComponentAxis(version, base, 'variants', 'Filter', { persistentActive: true })
  const toggle = { ...base, variant: 'Toggle' }
  assert.ok(availableComponentStates(openComponent(version)).includes('Active + Focus'))
  for (const state of ['Pressed', 'Active + Focus', 'Disabled', 'Active + Hover', 'Active', 'Focus', 'Hover']) {
    version = addComponentAxis(version, toggle, 'states', state)
  }
  const settings = openComponent(version)
  const all = ['Default', 'Hover', 'Focus', 'Active', 'Disabled', 'Active + Hover', 'Active + Focus', 'Pressed']
  assert.deepEqual(componentStateRows(settings), all)
  assert.deepEqual(componentStateRows(settings).map(componentStateLabel), ['Default', 'Hover', 'Focus', 'Active', 'Disabled', 'Active Hover', 'Active Focus', 'Pressed'])
  assert.deepEqual(variantComponentStates(settings, 'Primary'), ['Default', 'Hover', 'Focus', 'Disabled', 'Pressed'])
  assert.deepEqual(variantComponentStates(settings, 'Toggle'), all)
  assert.deepEqual(variantComponentStates(settings, 'Filter'), all)
  assert.equal(componentCells(settings).length, 21)
  const focus = { ...toggle, state: 'Active + Focus' }
  version = changeComponentBinding(version, focus, 'label', { kind: 'text', value: 'Keep this binding' })
  const off = changePersistentActiveState(version, 'Toggle', false)
  assert.equal(variantComponentStates(openComponent(off), 'Toggle').includes(focus.state), false)
  const removed = removeComponentAxis(off, 'states', 'Active + Hover')
  assert.equal(componentStateRows(openComponent(removed)).includes('Active + Hover'), false)
  const restored = changePersistentActiveState(removed, 'Toggle', true)
  assert.equal(selectedComponentVersion(restored, focus).properties.label.value, 'Keep this binding')
  assert.equal(variantComponentStates(openComponent(restored), 'Toggle').includes('Active + Hover'), false)
  const newlyEnabled = changePersistentActiveState(restored, 'Primary', true)
  assert.ok(variantComponentStates(openComponent(newlyEnabled), 'Primary').includes(focus.state))
  const renamed = renameComponentAxis(newlyEnabled, 'variants', 'Toggle', 'Selected')
  assert.equal(hasPersistentActiveState(openComponent(renamed), 'Selected'), true)
})

test('variant-wide edits update every state in the selected size and preserve other sizes and variants', () => {
  const initial = makeComponentVersion('scoped-button', 'Continue')
  const base = firstComponentCell(openComponent(initial))
  let version = addComponentAxis(initial, base, 'sizes', 'L')
  version = addComponentAxis(version, base, 'states', 'Hover')
  version = addComponentAxis(version, base, 'variants', 'Secondary')
  version = { ...version, editor: { ...version.editor, cells: {} } }
  const hover = { ...base, size: 'L', state: 'Hover' }
  const label = { kind: 'text', value: 'Primary action' }
  const padding = { kind: 'text', value: '14px' }
  version = changeComponentBinding(version, hover, 'label', label, 'variant')
  version = changeComponentBinding(version, hover, 'paddingBlock', padding, 'variant')
  version = changeComponentCellDetails(version, hover, { parts: { outline: { status: 'na' } } }, 'variant')
  for (const state of ['Default', 'Hover']) {
    const large = selectedComponentVersion(version, { ...hover, state })
    assert.deepEqual(large.properties.label, label)
    assert.deepEqual(large.properties.paddingBlock, padding)
    assert.equal(large.editor.parts.find(part => part.id === 'outline').status, 'na')
    for (const untouched of [{ ...base, state }, { ...base, state, variant: 'Secondary' }, { ...hover, state, variant: 'Secondary' }]) {
      const cell = selectedComponentVersion(version, untouched)
      assert.deepEqual(cell.properties, initial.properties)
      assert.equal(cell.editor.parts.find(part => part.id === 'outline').status, undefined)
    }
  }
  const mediumLabel = { kind: 'text', value: 'Medium primary' }
  const changedBase = changeComponentBinding(version, base, 'label', mediumLabel, 'variant')
  assert.deepEqual(selectedComponentVersion(changedBase, { ...base, state: 'Hover' }).properties.label, mediumLabel)
  assert.deepEqual(selectedComponentVersion(changedBase, hover).properties.label, label)
  assert.deepEqual(selectedComponentVersion(changedBase, { ...base, variant: 'Secondary' }).properties.label, initial.properties.label)
})

test('semantic bindings resolve each mode for contrast checks and exclude primitive shades from the picker', () => {
  const colours = { 'colour.ink.900': '#000000', 'colour.paper.100': '#FFFFFF', 'colour.bg.action': '#FFFFFF' }
  const bindings = { 'colour.bg.action': { light: 'colour.paper.100', dark: 'colour.ink.900' } }
  const foundations = { ...phaseOneProject.foundations, colours }
  const initial = makeComponentVersion('component-example', 'Example')
  const cell = firstComponentCell(openComponent(initial))
  const withFill = changeComponentBinding(initial, cell, 'fill', { kind: 'colours', token: 'colour.bg.action' })
  const version = changeComponentBinding(withFill, cell, 'text', { kind: 'colours', token: 'colour.ink.900' })
  assert.deepEqual(publishedBindingOptions('colours', foundations, bindings).map(([id]) => id), ['colour.bg.action'])
  const results = componentChecks(version, cell, foundations, bindings)
  assert.equal(results.find(check => check.label === 'Label on fill · Light').result, 'pass')
  assert.equal(results.find(check => check.label === 'Label on fill · Dark').result, 'fail')
  assert.equal(results.find(check => check.label === 'Label on fill · Light').fix, undefined)
  assert.deepEqual(results.find(check => check.label === 'Label on fill · Dark').fix, { partId: 'label', property: 'text', mode: 'dark' })
})

test('label and icon checks use the selected fill in each appearance, including inherited icon colour', () => {
  const colours = { 'colour.bg.action': '#FFFFFF', 'colour.text.action': '#000000', 'colour.icon.action': '#FFFFFF',
    'colour.bg.surface': '#777777', 'colour.black.900': '#000000', 'colour.white.100': '#FFFFFF' }
  const bindings = { 'colour.bg.action': { light: 'colour.white.100', dark: 'colour.black.900' },
    'colour.text.action': { light: 'colour.black.900', dark: 'colour.white.100' },
    'colour.icon.action': { light: 'colour.white.100', dark: 'colour.white.100' } }
  const foundations = { ...phaseOneProject.foundations, colours, icons: { search: '<svg />' } }
  const initial = makeComponentVersion('component-example', 'Search')
  const cell = firstComponentCell(openComponent(initial))
  let version = changeComponentBinding(initial, cell, 'fill', { kind: 'colours', token: 'colour.bg.action' })
  version = changeComponentBinding(version, cell, 'text', { kind: 'colours', token: 'colour.text.action' })
  version = changeComponentBinding(version, cell, 'showIcon', { kind: 'text', value: 'true' })
  version = changeComponentBinding(version, cell, 'icon', { kind: 'text', value: 'search' })
  const icons = { search: { decorative: false, label: 'Search', category: 'Actions', tags: [] } }
  const results = candidate => Object.fromEntries(componentChecks(candidate, cell, foundations, bindings, icons).map(check => [check.label, check]))
  const inherited = results(version)
  for (const mode of ['Light', 'Dark']) {
    assert.equal(inherited[`Label on fill · ${mode}`].value, '21.00:1')
    assert.equal(inherited[`Icon on fill · ${mode}`].value, '21.00:1')
  }
  const explicit = changeComponentBinding(version, cell, 'iconColour', { kind: 'colours', token: 'colour.icon.action' })
  const measured = results(explicit)
  assert.equal(measured['Icon on fill · Light'].value, '1.00:1')
  assert.equal(measured['Icon on fill · Light'].result, 'fail')
  assert.deepEqual(measured['Icon on fill · Light'].fix, { partId: 'icon', property: 'iconColour', mode: 'light' })
  assert.equal(measured['Icon on fill · Dark'].result, 'pass')
  const hidden = changeComponentCellDetails(explicit, cell, { parts: { label: { status: 'na' } } })
  assert.equal(results(hidden)['Label on fill · Light'], undefined)
  assert.equal(results(hidden)['Icon on fill · Light'].value, '1.00:1')
})

test('dark component contrast measures the elevation surface used by the button', () => {
  const initial = makeComponentVersion('component-example', 'Start')
  const base = firstComponentCell(openComponent(initial))
  let version = addComponentAxis(initial, base, 'states', 'Hover')
  const cell = { ...base, state: 'Hover' }
  for (const [key, value] of Object.entries({ fill: { kind: 'text', value: '#FFFFFF' },
    text: { kind: 'text', value: '#FFFFFF' }, shadow: { kind: 'elevation', token: 'elevation.1' },
    icon: { kind: 'text', value: 'arrow' }, showIcon: { kind: 'text', value: 'true' } })) {
    version = changeComponentBinding(version, cell, key, value)
  }
  const foundations = { ...phaseOneProject.foundations, elevation: { 'elevation.1': '0 1px 2px #000' }, icons: { arrow: '<svg />' } }
  const darkElevation = { 'elevation.1': { boxShadow: '0 1px 2px #000', backgroundColor: '#000000' } }
  const checks = componentChecks(version, cell, foundations, {}, undefined, darkElevation)
  const baseline = componentChecks(version, base, foundations, {}, undefined, darkElevation)
  assert.equal(baseline.find(check => check.label === 'Label on fill · Dark').result, 'pending')
  for (const part of ['Label', 'Icon']) {
    assert.equal(checks.find(check => check.label === `${part} on fill · Light`).value, '1.00:1')
    const dark = checks.find(check => check.label === `${part} on fill · Dark`)
    assert.equal(dark.value, '21.00:1')
    assert.equal(dark.result, 'pass')
  }
})

test('Button colour options fall back independently for each part', () => {
  const foundations = { ...phaseOneProject.foundations, colours: {
    'colour.ink.900': '#101010', 'colour.paper.100': '#FFFFFF', 'colour.bg.action': '#FFFFFF', 'colour.text.action': '#101010',
  } }
  const options = role => buttonColourOptions(foundations, {}, role).map(([id]) => id)
  assert.deepEqual(options('background'), ['colour.bg.action'])
  assert.deepEqual(options('label'), ['colour.text.action'])
  assert.deepEqual(options('outline'), ['colour.ink.900', 'colour.paper.100'])
})

test('Button applies shared dimensions, type style, icon spacing and signed focus offset to a composition', () => {
  const initial = makeComponentVersion('contract-button', 'Continue')
  const editor = openComponent(initial)
  assert.deepEqual(editor.parts.map(part => part.label), ['Background fill', 'Label', 'Icon', 'Outline', 'Focus indicator', 'Size & shape'])
  const geometry = ['padding', 'paddingBlock', 'radius', 'height']
  assert.deepEqual(editor.parts.find(part => part.id === 'sizeShape').properties, geometry)
  assert.ok(editor.parts.filter(part => part.id !== 'sizeShape').every(part => part.properties.every(key => !geometry.includes(key))))
  assert.ok(!editor.parts.find(part => part.id === 'icon').properties.includes('showIcon'))
  const version = { ...initial, id: 'button-version', editor: { ...editor, iconPosition: 'Trailing' }, properties: {
    ...initial.properties, padding: { kind: 'spacing', token: 'spacing.action' }, radius: { kind: 'radii', token: 'radius.action' },
    paddingBlock: { kind: 'text', value: '5px' },
    typeStyle: { kind: 'typography', token: 'action' }, iconGap: { kind: 'spacing', token: 'spacing.icon' },
    border: { kind: 'colours', token: 'colour.focus' }, focusOffset: { kind: 'text', value: '-3px' },
    icon: { kind: 'text', value: 'arrow-right' }, showIcon: { kind: 'text', value: 'true' },
  } }
  const foundations = { ...phaseOneProject.foundations, spacing: { ...phaseOneProject.foundations.spacing, 'spacing.icon': 6 },
    typography: { action: { fontSize: 15, fontWeight: 600, lineHeight: 20, lineHeightUnit: 'px' } },
    icons: { 'arrow-right': '<svg />' } }
  const reference = { entityId: version.entityId, kind: 'component', versionId: version.id }
  const project = { ...phaseOneProject, foundations, entities: { [version.entityId]: { ...reference, id: version.entityId, name: 'Continue' } },
    versions: { [version.id]: version } }
  const element = resolveComposition(project, reference).element
  assert.equal(element.styles.paddingInline, foundations.spacing['spacing.action'])
  assert.equal(element.styles.paddingBlock, '5px')
  assert.equal(element.styles.minHeight, '44px')
  assert.equal(element.styles.borderRadius, foundations.radii['radius.action'])
  assert.equal(element.styles.boxShadow, 'inset 0 0 0 1px #0b1424')
  assert.equal(element.styles.fontSize, 15)
  assert.equal(element.styles.lineHeight, '20px')
  assert.equal(element.styles.gap, 6)
  assert.equal(element.icon.position, 'Trailing')
  assert.equal(element.focus.offset, -3)
  const disabled = { ...version, editor: { ...version.editor,
    parts: editor.parts.map(part => ({ ...part, status: 'na' })) } }
  const inactive = resolveComposition({ ...project, versions: { [version.id]: disabled } }, reference).element
  assert.equal(inactive.styles.backgroundColor, 'transparent')
  assert.equal(inactive.styles.paddingInline, element.styles.paddingInline)
  assert.equal(inactive.styles.paddingBlock, element.styles.paddingBlock)
  assert.equal(inactive.styles.borderRadius, element.styles.borderRadius)
  assert.equal(inactive.styles.boxShadow, undefined)
  assert.equal(inactive.styles.fontSize, undefined)
  assert.equal(inactive.content, undefined)
  assert.equal(inactive.icon, undefined)
  assert.equal(inactive.focus, undefined)
})

test('size and shape edits and the icon-only button name are scoped to the selected matrix cell', () => {
  const initial = { ...makeComponentVersion('search-button', 'Search'), id: 'search-version' }
  const base = firstComponentCell(openComponent(initial))
  let version = addComponentAxis(initial, base, 'states', 'Hover')
  const cell = { ...base, state: 'Hover' }
  const foundations = { ...phaseOneProject.foundations, icons: { magnifier: '<svg />' } }
  for (const [key, value] of Object.entries({ padding: '16px', paddingBlock: '6px', radius: '4px', height: '18px',
    showIcon: 'true', icon: 'magnifier' })) {
    version = changeComponentBinding(version, cell, key, { kind: 'text', value })
  }
  version = changeComponentCellDetails(version, cell, { parts: { label: { status: 'na' } } })
  assert.equal(buttonAccessibleName(selectedComponentVersion(version, cell), {}), 'Search')
  const checks = componentChecks(version, cell, foundations, {})
  assert.ok(!checks.some(check => check.label === 'Accessible name'))
  const unnamed = changeComponentBinding(version, cell, 'label', { kind: 'text', value: '' })
  assert.deepEqual(componentChecks(unnamed, cell, foundations, {}).find(check => check.label === 'Accessible name').fix,
    { partId: 'label', property: 'accessibleName' })
  assert.deepEqual(checks.find(check => check.label === 'Target height').fix, { partId: 'sizeShape', property: 'height' })
  version = changeComponentBinding(version, cell, 'accessibleName', { kind: 'text', value: 'Search items' })
  assert.ok(!componentChecks(version, cell, foundations, {}).some(check => check.label === 'Accessible name' || check.value === 'Label'))
  assert.deepEqual(selectedComponentVersion(version, base).properties, initial.properties)

  const selected = selectedComponentVersion(version, cell)
  const entity = { id: version.entityId, kind: 'component', name: 'Search' }
  const project = { ...phaseOneProject, foundations, entities: { [entity.id]: entity }, versions: { [version.id]: selected } }
  const exported = compositionReactDownload(project, selected, entity)
  assert.match(exported.source, /"accessibleName": "Search items"/)
  assert.match(exported.source, /'aria-label': .*node\.accessibleName/)
  assert.match(exported.source, /"paddingInline": "16px"/)
  assert.match(exported.source, /"paddingBlock": "6px"/)
  assert.match(exported.source, /"borderRadius": "4px"/)
  assert.match(exported.source, /"minHeight": "18px"/)
  const hidden = changeComponentBinding(version, cell, 'showIcon', { kind: 'text', value: 'false' })
  assert.equal(selectedComponentVersion(hidden, cell).properties.accessibleName.value, 'Search items')
  assert.ok(!componentChecks(hidden, cell, foundations, {}).some(check => check.label.startsWith('Icon on fill')))
})

test('the imported Icon Button uses the Button contract and the published search icon', () => {
  const foundations = { ...phaseOneProject.foundations, icons: { 'icon.search': '<svg />' }, sizes: { 'size.control.m': 44 } }
  const version = { ...makeIconButtonVersion(figmaIconButtonId, foundations), id: 'search-v1' }
  const settings = openComponent(version)
  assert.equal(settings.type, 'Button')
  assert.equal(componentTypes.includes('Icon Button'), false)
  assert.equal(componentCells(settings).length, 8)
  assert.equal(settings.parts.find(part => part.id === 'label').status, 'na')
  assert.deepEqual(version.properties.icon, { kind: 'text', value: 'icon.search' })
  const entity = { id: figmaIconButtonId, kind: 'component', name: 'Icon Button' }
  const project = { ...phaseOneProject, foundations, entities: { [entity.id]: entity }, versions: { [version.id]: version } }
  const node = resolveComposition(project, { kind: 'component', entityId: entity.id, versionId: version.id })
  assert.equal(node.element.element, 'button')
  assert.equal(node.element.content, undefined)
  assert.equal(node.element.accessibleName, 'Search')
  assert.equal(node.element.styles.width, 44)
  assert.equal(node.element.styles.minHeight, 44)
  assert.equal(node.element.icon.size, 20)
  assert.match(compositionReactDownload(project, version, entity).source, /"accessibleName": "Search"/)
  const unbound = makeIconButtonVersion(figmaIconButtonId, phaseOneProject.foundations)
  assert.deepEqual(componentChecks(unbound, firstComponentCell(openComponent(unbound)), phaseOneProject.foundations, {})
    .find(check => check.label === 'Icon binding')?.fix, { partId: 'icon', property: 'icon' })
})

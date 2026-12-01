import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addComponentAxis, changeComponentBinding, changeComponentCellDetails, componentCellKey, componentChecks, componentStateBehaviour,
  firstComponentCell, makeComponentVersion, openComponent, publishedBindingOptions, removeComponentAxis, renameComponentAxis,
  selectedComponentVersion } from '../src/domain/component-editor.ts'
import { phaseOneProject } from '../src/fixtures/phase-one.ts'
import { buttonColourOptions } from '../src/domain/button-contract.ts'
import { resolveComposition } from '../src/domain/composition.ts'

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
  assert.deepEqual(componentChecks(hoverOnly, hover, phaseOneProject.foundations, {}).find(check => check.label === 'Required parts').fix,
    { partId: 'focus', reason: true })
  assert.ok(!componentChecks(hoverOnly, base, phaseOneProject.foundations, {}).some(check => check.label === 'Required parts'))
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
  assert.deepEqual(editor.parts.map(part => part.label), ['Background fill', 'Label', 'Icon', 'Outline', 'Focus indicator'])
  assert.ok(editor.parts[0].properties.includes('padding') && editor.parts[3].properties.includes('padding'))
  assert.ok(editor.parts[0].properties.includes('radius') && editor.parts[3].properties.includes('radius'))
  const version = { ...initial, id: 'button-version', editor: { ...editor, iconPosition: 'Trailing' }, properties: {
    ...initial.properties, padding: { kind: 'spacing', token: 'spacing.action' }, radius: { kind: 'radii', token: 'radius.action' },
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
  assert.equal(element.styles.borderRadius, foundations.radii['radius.action'])
  assert.equal(element.styles.boxShadow, 'inset 0 0 0 1px #0b1424')
  assert.equal(element.styles.fontSize, 15)
  assert.equal(element.styles.lineHeight, '20px')
  assert.equal(element.styles.gap, 6)
  assert.equal(element.icon.position, 'Trailing')
  assert.equal(element.focus.offset, -3)
  const disabled = { ...version, editor: { ...version.editor,
    parts: editor.parts.map(part => part.id === 'outline' ? part : { ...part, status: 'na' }) } }
  const inactive = resolveComposition({ ...project, versions: { [version.id]: disabled } }, reference).element
  assert.equal(inactive.styles.backgroundColor, 'transparent')
  assert.equal(inactive.styles.paddingInline, element.styles.paddingInline)
  assert.equal(inactive.styles.borderRadius, element.styles.borderRadius)
  assert.equal(inactive.styles.boxShadow, element.styles.boxShadow)
  assert.equal(inactive.styles.fontSize, undefined)
  assert.equal(inactive.content, undefined)
  assert.equal(inactive.icon, undefined)
  assert.equal(inactive.focus, undefined)
})

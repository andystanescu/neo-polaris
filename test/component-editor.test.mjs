import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addComponentAxis, changeComponentBinding, componentChecks, firstComponentCell, makeComponentVersion,
  openComponent, publishedBindingOptions, selectedComponentVersion } from '../src/domain/component-editor.ts'
import { phaseOneProject } from '../src/fixtures/phase-one.ts'

test('new matrix cells copy the selected cell and keep overrides isolated until explicitly applied', () => {
  const initial = makeComponentVersion('component-example', 'Example')
  const base = firstComponentCell(openComponent(initial))
  const primary = { kind: 'text', value: 'Primary' }
  const hover = { ...base, state: 'Hover' }
  const secondary = { kind: 'text', value: 'Alternative' }
  const version = addComponentAxis(changeComponentBinding(initial, base, 'label', primary), base, 'states', 'Hover')
  const changed = changeComponentBinding(version, base, 'label', secondary)
  assert.deepEqual(selectedComponentVersion(changed, hover).properties.label, primary)
  assert.deepEqual(selectedComponentVersion(changed, base).properties.label, secondary)
  const applied = changeComponentBinding(changed, base, 'label', secondary, 'states')
  assert.deepEqual(selectedComponentVersion(applied, hover).properties.label, secondary)
  assert.equal(addComponentAxis(applied, base, 'states', 'hover'), applied)
})

test('semantic bindings resolve each mode for contrast checks and exclude primitive shades from the picker', () => {
  const colours = { 'colour.ink.900': '#000000', 'colour.paper.100': '#FFFFFF', 'colour.bg.action': '#FFFFFF' }
  const bindings = { 'colour.bg.action': { light: 'colour.paper.100', dark: 'colour.ink.900' } }
  const foundations = { ...phaseOneProject.foundations, colours }
  const initial = makeComponentVersion('component-example', 'Example')
  const cell = firstComponentCell(openComponent(initial))
  const version = changeComponentBinding(initial, cell, 'fill', { kind: 'colours', token: 'colour.bg.action' })
  assert.deepEqual(publishedBindingOptions('colours', foundations, bindings).map(([id]) => id), ['colour.bg.action'])
  const results = componentChecks(version, cell, foundations, bindings)
  assert.equal(results.find(check => check.label === 'Label on fill · Light').result, 'pass')
  assert.equal(results.find(check => check.label === 'Label on fill · Dark').result, 'fail')
})

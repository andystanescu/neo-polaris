import test from 'node:test'
import assert from 'node:assert/strict'
import { contrastRatio, splitColours } from '../src/domain/colours.ts'
import { buildContrastMatrix, isMatrixPair, matrixBackgroundGroups, matrixPair, matrixPairKey, matrixResult, matrixVisibleRows, previewMatrixFix, suggestMatrixShade } from '../src/domain/contrast-matrix.ts'
import { semanticColourGroups } from '../src/domain/semantic-colour-groups.ts'
import { emptyWorkspaceProject } from '../src/domain/workspace-import.ts'
import { contrastPairHref, readContrastPairLocation, semanticTokenHref } from '../src/app/contrast-matrix-location.ts'

const colours = {
  'colour.neutral.50': '#fff', 'colour.neutral.100': '#eee', 'colour.neutral.500': '#777',
  'colour.neutral.700': '#555', 'colour.neutral.950': '#000',
  'colour.text.link': '#777', 'colour.text.disabled': '#777', 'colour.icon.default': '#777',
  'colour.border.subtle': '#777', 'colour.border.control': '#777',
  'colour.bg.canvas': '#fff', 'colour.bg.subtle': '#eee', 'colour.bg.brand': '#fff',
}
const mapping = (light, dark) => ({ light: `colour.neutral.${light}`, dark: `colour.neutral.${dark}` })
const bindings = {
  'colour.text.link': mapping(500, 100), 'colour.text.disabled': mapping(500, 100),
  'colour.icon.default': mapping(500, 100), 'colour.border.subtle': mapping(500, 100),
  'colour.border.control': mapping(500, 100), 'colour.bg.canvas': mapping(50, 950),
  'colour.bg.subtle': mapping(100, 950), 'colour.bg.brand': mapping(50, 950),
}
const component = {
  id: 'label-2', entityId: 'label', kind: 'component', number: '2.0',
  properties: { text: { kind: 'colours', token: 'colour.text.link' }, bg: { kind: 'colours', token: 'colour.bg.brand' } },
  structure: { styles: { color: 'text', backgroundColor: 'bg' } },
}
const reference = { entityId: 'label', versionId: 'label-2', kind: 'component' }
const project = {
  ...emptyWorkspaceProject, entities: { label: { name: 'Label', kind: 'component' }, screen: { name: 'Screen', kind: 'layout' } },
  versions: {
    'label-2': component,
    'label-1': { ...component, id: 'label-1', number: '1.0', properties: {} },
    'screen-1': { id: 'screen-1', entityId: 'screen', kind: 'layout', number: '1.0', properties: {},
      regions: [{ items: [reference, reference] }] },
  },
}
const data = semanticColourGroups(new Map(splitColours(colours).semantic), colours, bindings, {}, project)

test('Semantic fix links preserve the exact pair and mode through the Colours route', () => {
  const foreground = 'colour.text/link', background = 'colour.bg/surface'
  const [area, item, tab, section] = contrastPairHref(foreground, background, 'dark').slice(1).split('/')
  assert.deepEqual([area, item, tab], ['foundations', 'colours', 'contrast'])
  const location = readContrastPairLocation(section)
  assert.deepEqual(location, { mode: 'dark', key: matrixPairKey(foreground, background), foreground })
  assert.equal(semanticTokenHref(location.foreground), '#foundations/colours/colour.text%2Flink')
  assert.equal(readContrastPairLocation('light:%'), undefined)
  assert.equal(readContrastPairLocation('dark:%5B%22wrong%22%2C%22colour.bg.surface%22%5D'), undefined)
  assert.equal(readContrastPairLocation('invalid:pair'), undefined)
})

test('Semantic and Matrix check the same declared and used pairs and always skip exclusions', () => {
  const foreground = 'colour.text.link'
  const { semantic, palettes } = splitColours(colours)
  for (const exclusions of [[], [matrixPairKey(foreground, 'colour.bg.subtle'), matrixPairKey(foreground, 'colour.bg.brand')]]) {
    const sameRules = semanticColourGroups(new Map(semantic), colours, bindings, {}, project, palettes, exclusions)
    const { pairs } = buildContrastMatrix(sameRules, bindings, project, exclusions)
    const semanticKeys = new Set(sameRules.backgroundChecks.filter(check => check.foreground === foreground)
      .map(check => matrixPairKey(check.foreground, check.background)))
    const matrixKeys = new Set([...pairs.values()].filter(pair => pair.foreground === foreground && isMatrixPair(pair)).map(pair => pair.key))
    assert.deepEqual(semanticKeys, matrixKeys)
    assert.equal(semanticKeys.has(matrixPairKey(foreground, 'colour.bg.brand')), exclusions.length === 0)
    assert.equal(sameRules.backgroundChecks.some(check => check.foreground === 'colour.icon.default' && check.background === 'colour.bg.brand'), false)
  }
})

test('calculates both modes, categorises results and counts layout placements', () => {
  const { pairs, backgrounds } = buildContrastMatrix(data, bindings, project, [])
  assert.deepEqual(backgrounds, ['colour.bg.canvas', 'colour.bg.subtle', 'colour.bg.brand'])
  const link = matrixPair(pairs, 'colour.text.link', 'colour.bg.subtle')
  assert.equal(matrixResult(link, 'light'), 'fails')
  assert.equal(matrixResult(link, 'dark'), 'pass')
  assert.equal(link.declared, true)
  assert.equal(matrixResult(matrixPair(pairs, 'colour.text.disabled', 'colour.bg.canvas'), 'light'), 'exempt')
  assert.equal(matrixResult(matrixPair(pairs, 'colour.border.subtle', 'colour.bg.canvas'), 'light'), 'exempt')
  assert.equal(matrixResult(matrixPair(pairs, 'colour.border.control', 'colour.bg.canvas'), 'light'), 'pass')
  const used = matrixPair(pairs, 'colour.text.link', 'colour.bg.brand')
  assert.equal(used.declared, false)
  assert.deepEqual(used.usage, [{ name: 'Screen', href: '#layouts/screen', count: 2 }])
  const excluded = buildContrastMatrix(data, bindings, project, [link.key, used.key]).pairs
  assert.equal(isMatrixPair(excluded.get(link.key)), false)
  assert.equal(isMatrixPair(excluded.get(used.key)), false)
  assert.deepEqual(excluded.get(link.key).ratios, { light: undefined, dark: undefined })
  assert.deepEqual(excluded.get(used.key).ratios, { light: undefined, dark: undefined })
  assert.deepEqual(excluded.get(used.key).usage, used.usage)
  assert.equal(suggestMatrixShade(link, 'light', data, bindings, pairs.values()).shade, 'colour.neutral.700')
  assert.equal(suggestMatrixShade(link, 'dark', data, bindings, pairs.values()), undefined)
})

test('keeps precise ratios for pass decisions and composites translucent foregrounds', () => {
  assert.equal(matrixResult({ ratios: { light: 4.496 }, threshold: 4.5 }, 'light'), 'fails')
  assert.equal(matrixResult({ ratios: { light: 4.99 }, threshold: 4.5 }, 'light'), 'close')
  assert.equal(contrastRatio('#0000', '#fff'), 1)
  assert.equal(contrastRatio('#000f', '#ffff'), 21)
  assert.equal(contrastRatio('#000', '#fff8'), undefined)
})

test('omits incompletely mapped rows and columns from every mode', () => {
  const partialBindings = {
    ...bindings,
    'colour.text.link': { light: bindings['colour.text.link'].light },
    'colour.bg.brand': { dark: bindings['colour.bg.brand'].dark },
  }
  const partial = semanticColourGroups(new Map(splitColours(colours).semantic), colours, partialBindings, {}, project)
  const matrix = buildContrastMatrix(partial, partialBindings, project, [])
  assert.deepEqual(matrix.foregrounds.text, ['colour.text.disabled'])
  assert.deepEqual(matrix.backgrounds, ['colour.bg.canvas', 'colour.bg.subtle'])
  assert.ok([...matrix.pairs.values()].every(pair => pair.ratios.light !== undefined && pair.ratios.dark !== undefined))
})

test('previews a fix across the matrix without mutating the draft or the other mode', () => {
  const fix = { foreground: 'colour.text.link', mode: 'light', shade: 'colour.neutral.700' }
  const preview = previewMatrixFix(data, bindings, fix)
  assert.equal(preview.bindings[fix.foreground].light, fix.shade)
  assert.equal(preview.data.light[fix.foreground], '#555')
  assert.equal(data.light[fix.foreground], '#777')
  assert.equal(preview.data.dark, data.dark)
  assert.equal(bindings[fix.foreground].light, 'colour.neutral.500')
  const { pairs } = buildContrastMatrix(preview.data, preview.bindings, project, [])
  assert.equal(matrixResult(matrixPair(pairs, fix.foreground, 'colour.bg.subtle'), 'light'), 'pass')
})

test('groups complete backgrounds in panel order and keeps custom backgrounds available', () => {
  const backgrounds = ['colour.bg.brand-hover', 'colour.bg.scrim', 'colour.bg/pressed', 'colour.bg.custom',
    'colour.bg.canvas', 'colour.bg.brand', 'colour.bg.danger-subtle', 'colour.bg.nav-active', 'colour.bg.input-hover']
  assert.deepEqual(matrixBackgroundGroups(backgrounds).map(({ id, tokens }) => [id, tokens]), [
    ['surfaces', ['colour.bg.canvas', 'colour.bg.custom']], ['states', ['colour.bg/pressed']],
    ['brand', ['colour.bg.brand', 'colour.bg.brand-hover']], ['status', ['colour.bg.danger-subtle']],
    ['navigation', ['colour.bg.nav-active']], ['controls', ['colour.bg.input-hover']], ['overlays', ['colour.bg.scrim']],
  ])
})

test('retains rows with a used or declared pair and restores blank rows when the filter is off', () => {
  const { pairs, foregrounds } = buildContrastMatrix(data, bindings, project, [])
  assert.deepEqual(matrixVisibleRows(foregrounds.text, ['colour.bg.brand'], pairs, true), ['colour.text.link'])
  assert.deepEqual(matrixVisibleRows(foregrounds.text, ['colour.bg.brand'], pairs, false), foregrounds.text)
})

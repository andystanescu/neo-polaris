import test from 'node:test'
import assert from 'node:assert/strict'
import { parseFigmaLink } from '../src/domain/figma-link.ts'
import { prepareFigmaImport } from '../src/domain/figma-import.ts'

test('Figma node import preserves imported data and existing workspace values', () => {
  const source = parseFigmaLink('https://www.figma.com/design/example1/Button?node-id=4-2')
  assert.deepEqual(source, { key: 'example1', nodeId: '4:2' })
  assert.throws(() => parseFigmaLink('https://www.figma.com.example.com/design/example1'))
  const project = {
    schemaVersion: 1, entities: {}, versions: {},
    foundations: { colours: { 'colour.brand': '#ffffff' }, radii: {}, spacing: {}, breakpoints: {} },
  }
  const data = {
    source, file: { name: 'Example', nodes: { '4:2': { document: {
      id: '4:2', name: 'Button', type: 'COMPONENT_SET',
      children: [{ id: '4:3', name: 'State=Default', type: 'COMPONENT', styles: { text: 's1' }, style: { fontFamily: 'Inter' } }],
    }, styles: { s1: { name: 'Button label', styleType: 'TEXT' } } } } },
    variables: {
      variableCollections: { c1: { defaultModeId: 'm1', modes: [{ modeId: 'm1', name: 'Light' }, { modeId: 'm2', name: 'Dark' }] } },
      variables: {
        v1: { name: 'Brand', variableCollectionId: 'c1', resolvedType: 'COLOR', valuesByMode: {
          m1: { r: 0, g: 0, b: 0 }, m2: { r: 1, g: 0, b: 0 },
        } },
        v2: { name: 'Action/Fill', variableCollectionId: 'c1', resolvedType: 'COLOR', valuesByMode: {
          m1: { type: 'VARIABLE_ALIAS', id: 'v1' }, m2: { type: 'VARIABLE_ALIAS', id: 'v1' },
        } },
      },
    },
  }
  const imported = prepareFigmaImport(project, data)
  assert.equal(imported.project.foundations.colours['colour.brand'], '#ffffff')
  assert.equal(imported.project.foundations.colours['colour.action.fill'], '#000000')
  assert.equal(imported.project.foundations.colours['colour.action.fill.mode.dark'], '#ff0000')
  assert.equal(imported.project.foundations.typography['button-label'].fontFamily, 'Inter')
  assert.deepEqual(imported.project.entities['figma-example1-4-2'].figmaDraft.variants, ['State=Default'])
  assert.equal(imported.report.components, 1)
  assert.ok(imported.report.findings.some(finding => finding.severity === 'Error' && finding.message.includes('colour.brand')))
  const repeated = prepareFigmaImport(imported.project, data)
  assert.equal(repeated.report.tokens, 0)
  assert.equal(repeated.report.components, 0)
})

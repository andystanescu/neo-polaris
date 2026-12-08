import test from 'node:test'
import assert from 'node:assert/strict'
import { parseFigmaLink } from '../src/domain/figma-link.ts'
import { prepareFigmaImport } from '../src/domain/figma-import.ts'
import { prepareFigmaLibraryImport } from '../src/domain/figma-library.ts'
import { polarisFigmaLibrary } from '../src/fixtures/polaris-figma-library.ts'
import { figmaComponentType, mappedFigmaComponentDraft } from '../src/domain/figma-component-types.ts'
import { changePersistentActiveState, componentVariantBehaviours, firstComponentCell, makeComponentVersion, openComponent } from '../src/domain/component-editor.ts'
import { catalogueStateCategories, componentStateCategories } from '../src/domain/component-state-categories.ts'
import { textInputFormat } from '../src/domain/text-input-design.ts'

test('uses the source node to assign catalogue components to editable type templates', () => {
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  const project = { schemaVersion: 1, foundations, entities: {}, versions: {} }
  const imported = prepareFigmaLibraryImport(project, polarisFigmaLibrary, {}).project
  const entity = name => Object.values(imported.entities).find(entry => entry.name === name)
  const draft = name => mappedFigmaComponentDraft(entity(name), foundations)
  for (const [name, type] of [['Checkbox', 'Choice Control'], ['Radio Button', 'Segment'], ['Toggle', 'Switch'],
    ['Select (open)', 'Select'], ['Version Option', 'List Item'], ['Status Chip', 'Badge'], ['Colour Picker', 'Dialog'],
    ['Spinner', 'Progress'], ['File Upload', 'File Upload'], ['Filter Tag', 'Tag'], ['Token Mapping Row', 'List Item']]) {
    assert.equal(figmaComponentType(entity(name)), type)
    assert.equal(openComponent(draft(name)).type, type)
  }
  assert.equal(textInputFormat(draft('Colour Input')), 'colour')
  assert.equal(textInputFormat(draft('Number Input')), 'number')
  assert.deepEqual(openComponent(draft('Text Input')).variants, ['Text', 'Textarea', 'Password', 'Search'])
  assert.equal(openComponent(draft('Icon Button')).type, 'Button')
  const radio = openComponent(draft('Radio'))
  assert.equal(componentVariantBehaviours(radio, firstComponentCell(radio).variant).radio, true)
  assert.equal(figmaComponentType({ ...entity('Radio'), name: 'Renamed option' }), 'Choice Control')
  assert.equal(figmaComponentType({ ...entity('Radio'), id: 'legacy-local-id' }), 'Choice Control')
  for (const name of ['Breadcrumb', 'Search Results Panel', 'Radio Group', 'Brand/Polaris Logo', 'Filter Tag Group']) {
    assert.equal(figmaComponentType(entity(name)), undefined)
    assert.equal(draft(name), undefined)
  }
  assert.deepEqual(imported.versions, {})
})

test('catalogue groups imported components by shared state categories', () => {
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  const project = { schemaVersion: 1, foundations, entities: {}, versions: {} }
  const imported = prepareFigmaLibraryImport(project, polarisFigmaLibrary, {}).project
  const groups = name => {
    const entity = Object.values(imported.entities).find(entry => entry.name === name)
    return catalogueStateCategories(entity, undefined, mappedFigmaComponentDraft(entity, foundations))
  }

  assert.deepEqual(componentStateCategories, ['Interaction', 'Selection', 'Toggle', 'Disclosure', 'Input',
    'Validation', 'Feedback', 'Data and progress', 'Drag and drop'])
  assert.deepEqual(groups('Radio'), ['Interaction', 'Selection'])
  assert.deepEqual(groups('Radio Button'), ['Interaction', 'Selection'])
  assert.deepEqual(groups('Checkbox'), ['Interaction', 'Toggle'])
  assert.deepEqual(groups('Search Result Row'), ['Interaction', 'Selection'])
  assert.deepEqual(groups('Tooltip'), ['Interaction', 'Disclosure'])
  assert.ok(groups('Text Input').includes('Validation'))
  assert.ok(groups('Text Input').includes('Input'))
  assert.ok(!groups('Text Input').includes('Data and progress'))
  assert.ok(groups('Toast').includes('Feedback'))
  assert.ok(groups('File Upload').includes('Drag and drop'))
  assert.ok(groups('Doc Block').includes('Drag and drop'))
  assert.ok(groups('Search Results Panel').includes('Data and progress'))
  assert.deepEqual(groups('Brand/Polaris Logo'), [])
})

test('catalogue state categories follow configured component behaviours', () => {
  const entity = { id: 'button', name: 'Button', kind: 'component' }
  const button = makeComponentVersion(entity.id, entity.name)
  const { variant } = firstComponentCell(openComponent(button))
  const toggle = changePersistentActiveState(button, variant, true)
  assert.deepEqual(catalogueStateCategories(entity, button), ['Interaction'])
  assert.deepEqual(catalogueStateCategories(entity, toggle), ['Interaction', 'Toggle'])
  assert.deepEqual(catalogueStateCategories(entity, changePersistentActiveState(toggle, variant, false)), ['Interaction'])
})

test('populates each library area without changing existing versions or foundation bindings', () => {
  const sourceId = id => `figma-${polarisFigmaLibrary.key}-${id.replace(':', '-')}`
  const button = { id: sourceId('6:302'), kind: 'component', name: 'My button' }
  const customSelect = { id: 'custom-select', kind: 'component', name: 'Select' }
  const oldLayout = { id: sourceId('11:350'), kind: 'component', name: 'Old layout import' }
  const project = { schemaVersion: 1, foundations: {}, versions: { saved: { entityId: button.id } },
    entities: { [button.id]: button, [customSelect.id]: customSelect, [oldLayout.id]: oldLayout } }
  const bindings = { 'colour.action.primary': { light: 'colour.beacon.500' } }
  const imported = prepareFigmaLibraryImport(project, polarisFigmaLibrary, bindings)
  assert.equal(imported.report.components, 138)
  assert.equal(imported.report.patterns, 11)
  assert.equal(imported.report.layouts, 19)
  assert.equal(imported.project.entities[button.id], button)
  assert.equal(imported.project.entities[customSelect.id], customSelect)
  assert.equal(imported.project.entities[sourceId('7:230')], undefined)
  assert.equal(imported.project.entities[oldLayout.id], oldLayout)
  assert.equal(imported.project.entities[oldLayout.id + '-layout'].kind, 'layout')
  assert.equal(imported.project.versions, project.versions)
  assert.equal(imported.project.foundations, project.foundations)
  assert.equal(imported.semanticColourBindings, bindings)
  const segment = imported.project.entities[sourceId('240:47')]
  const track = imported.project.entities[sourceId('240:101')]
  assert.equal(segment.figmaDraft.variantCount, 6)
  assert.deepEqual(track.figmaDraft.references, [{ name: 'Segment', count: 2, url: segment.figmaDraft.url }])
  const repeated = prepareFigmaLibraryImport(imported.project, polarisFigmaLibrary, bindings)
  assert.deepEqual(repeated.project, imported.project)
  assert.equal(repeated.report.retained, polarisFigmaLibrary.entries.length)
  assert.equal(repeated.report.findings.length, 0)
})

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
  assert.equal(imported.project.foundations.colours['colour.action.fill.mode.dark'], undefined)
  assert.equal(imported.semanticColourBindings['colour.action.fill']?.darkDirect, '#ff0000')
  assert.equal(imported.project.foundations.typography['button-label'].fontFamily, 'Inter')
  assert.deepEqual(imported.project.entities['figma-example1-4-2'].figmaDraft.variants, ['State=Default'])
  assert.equal(imported.report.components, 1)
  assert.ok(imported.report.findings.some(finding => finding.severity === 'Error' && finding.message.includes('colour.brand')))
  const repeated = prepareFigmaImport(imported.project, data, imported.semanticColourBindings)
  assert.equal(repeated.report.tokens, 0)
  assert.equal(repeated.report.components, 0)
})

test('maps both Figma modes to existing primitives by alias and keeps ambiguous literals unmapped', () => {
  const project = {
    schemaVersion: 1, entities: {}, versions: {}, foundations: { colours: {
      'colour.brand.50': '#fff', 'colour.paper.50': '#FFFFFF', 'colour.brand.900': '#000000',
    }, radii: {}, spacing: {}, breakpoints: {} },
  }
  const alias = id => ({ type: 'VARIABLE_ALIAS', id })
  const variable = (name, valuesByMode) => ({ name, variableCollectionId: 'theme', resolvedType: 'COLOR', valuesByMode })
  const white = { r: 1, g: 1, b: 1 }, black = { r: 0, g: 0, b: 0 }
  const data = {
    source: { key: 'example1' }, file: { name: 'Example', document: { id: '0:0', name: 'Example', type: 'DOCUMENT' } },
    variables: { variableCollections: { theme: { defaultModeId: 'dark', modes: [
      { modeId: 'dark', name: 'Dark' }, { modeId: 'light', name: 'Light' },
    ] } }, variables: {
      p1: variable('Primitives/Brand/50', { light: white, dark: white }),
      p2: variable('Primitives/Brand/900', { light: black, dark: black }),
      s1: variable('Text/Primary', { light: alias('p1'), dark: alias('p2') }),
      s2: variable('Text/Literal', { light: white, dark: black }),
    } },
  }
  const imported = prepareFigmaImport(project, data)
  assert.deepEqual(imported.semanticColourBindings, {
    'colour.text.primary': { light: 'colour.brand.50', dark: 'colour.brand.900' },
    'colour.text.literal': { dark: 'colour.brand.900' },
  })
  assert.equal(imported.project.foundations.colours['colour.text.primary'], '#ffffff')
  assert.equal(imported.project.foundations.colours['colour.primitives.brand.50'], undefined)
  assert.equal(imported.project.foundations.colours['colour.text.primary.mode.light'], undefined)
})

test('reconciles repeated colour namespaces in Figma variable names and aliases', () => {
  const project = {
    schemaVersion: 1, entities: {}, versions: {},
    foundations: { colours: { 'colour.brand.500': '#000000' }, radii: {}, spacing: {}, breakpoints: {} },
  }
  const variable = (name, valuesByMode) => ({ name, variableCollectionId: 'theme', resolvedType: 'COLOR', valuesByMode })
  const alias = { type: 'VARIABLE_ALIAS', id: 'primitive' }
  const imported = prepareFigmaImport(project, {
    source: { key: 'example1' }, file: { document: { id: '0:0', name: 'Example', type: 'DOCUMENT' } },
    variables: { variables: {
      primitive: variable('Colours/Color/brand/500', { light: { r: 0, g: 0, b: 0 } }),
      icon: variable('colour.color.icon.default', { light: alias }),
      double: variable('color/icon/default', { light: alias }),
    } },
  })
  assert.deepEqual(imported.project.foundations.colours, { 'colour.brand.500': '#000000', 'colour.icon.default': '#000000' })
  assert.deepEqual(imported.semanticColourBindings['colour.icon.default'], { light: 'colour.brand.500', dark: 'colour.brand.500' })
  assert.deepEqual(imported.report.findings, [])
})

test('normalizes non-colour Figma names and reports conflicting duplicates without picking one', () => {
  const project = { schemaVersion: 1, entities: {}, versions: {},
    foundations: { colours: {}, radii: {}, spacing: {}, breakpoints: {} } }
  const variable = (name, value) => ({ name, variableCollectionId: 'base', resolvedType: 'FLOAT', valuesByMode: { base: value } })
  const result = prepareFigmaImport(project, {
    source: { key: 'example1' }, file: { document: { id: '0:0', name: 'Example', type: 'DOCUMENT' } },
    variables: { variables: {
      root: variable('Spacing/Spacing/layout/gap', 8),
      duplicate: variable('spacing/layout/gap', 8),
      alias: variable('spacing/Spacing/layout/alias', { type: 'VARIABLE_ALIAS', id: 'root' }),
      size1: variable('Sizes/Size/control/compact', 24),
      size2: variable('Size/Sizes/control/compact', 40),
      radius: variable('Radii/Radius/control/round', 12),
    } },
  })
  assert.deepEqual(result.project.foundations.spacing, { 'spacing.layout.gap': 8, 'spacing.layout.alias': 8 })
  assert.deepEqual(result.project.foundations.radii, { 'radius.control.round': 12 })
  assert.deepEqual(result.project.foundations.sizes, {})
  assert.match(result.report.findings[0]?.message, /size.control.compact has conflicting values/)
})

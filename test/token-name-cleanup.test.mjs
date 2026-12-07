import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanWorkspaceTokenNames } from '../src/domain/token-name-cleanup.ts'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'
import { readWorkspace, readColourDraft, readComponentDraft } from '../src/app/preview-session.ts'

const at = '2026-12-07T10:00:00Z'
const old = {
  colour: 'colour.color.icon.default', shade: 'colour.colors.brand.500', locked: 'colour.colors.brand.900',
  background: 'colour.colour.bg.surface', spacing: 'spacing.spacing.layout.tight', radius: 'radius.radii.control.small',
  size: 'size.sizes.control.large', breakpoint: 'breakpoint.breakpoints.tablet',
  type: 'typography.typography.body.small', elevation: 'elevation.shadow.card', icon: 'icons.icon.arrow',
}
const clean = {
  colour: 'colour.icon.default', shade: 'colour.brand.500', locked: 'colour.brand.900',
  background: 'colour.bg.surface', spacing: 'spacing.layout.tight', radius: 'radius.control.small',
  size: 'size.control.large', breakpoint: 'breakpoint.tablet',
  type: 'typography.body.small', elevation: 'elevation.card', icon: 'icons.arrow',
}
const typeStyle = { fontSize: 14 }
const svg = '<svg />'
const shadow = '0px 2px 8px 0px #fff'
const mapping = { light: old.shade, dark: old.locked, background: old.background }
const bindings = { [old.colour]: mapping }
const pair = JSON.stringify([old.colour, old.background])
const colourSettings = { locks: [old.locked], methods: { 'colors.brand': 'srgb' }, names: { 'colors.brand': 'Brand' },
  bindings, groups: { icon: 'Icons' }, excludedPairs: [pair] }
const colours = { [old.colour]: '#fff', [old.shade]: '#FFF', [old.locked]: '#000', [old.background]: '#123456' }
const typographySettings = { categories: [], roles: {}, families: [],
  styleSettings: { [old.type]: { category: 'body', family: 'Inter' } }, documentation: {} }
const dimensionSettings = { base: 4, steps: [{ id: 'md', name: 'Medium', factor: 2 }],
  mappings: { spacing: { [old.spacing]: 'md' }, radii: { [old.radius]: 'md' }, sizes: { [old.size]: 'md' } } }
const entry = { id: old.elevation, name: 'Card shadow', darkSurface: old.background, darkOpacity: 1,
  layers: [{ x: 0, y: 2, blur: 8, spread: 0, colour: old.shade, opacity: 100 }] }
const properties = {
  label: { kind: 'text', value: old.colour }, color: { kind: 'colours', token: old.colour },
  padding: { kind: 'spacing', token: old.spacing }, radius: { kind: 'radii', token: old.radius },
  size: { kind: 'sizes', token: old.size }, type: { kind: 'typography', token: old.type },
  shadow: { kind: 'elevation', token: old.elevation }, icon: { kind: 'text', value: old.icon },
}
const component = { id: 'button-1', entityId: 'button', kind: 'component', number: '1.0', properties,
  structure: { element: 'button', styles: {} }, contract: { purpose: 'action', intendedUse: '', behaviour: [], accessibility: [] },
  editor: { type: 'Button', variants: ['Primary'], sizes: ['M'], states: ['Default'], parts: [],
    cells: { cell: { icon: properties.icon, color: properties.color } },
    accepted: { colour: { reason: 'Reviewed', signature: JSON.stringify([properties.color, null, '#fff']) } } } }
const region = { id: 'region', accepts: { kinds: ['component'], purposes: [], minItems: 0, maxItems: 1 },
  items: [{ entityId: 'button', versionId: 'button-1', kind: 'component' }],
  base: { flow: 'row', alignment: 'start', gap: old.spacing },
  responsive: [{ flow: 'column', alignment: 'start', gap: old.spacing, from: old.breakpoint }] }
const iconSettings = { rules: {}, details: { [old.icon]: { category: 'Actions', decorative: true, tags: [], label: '' } } }
const foundations = {
  colours, typography: { [old.type]: typeStyle }, elevation: { [old.elevation]: shadow }, icons: { [old.icon]: svg },
  spacing: { [old.spacing]: 8 }, radii: { [old.radius]: 8 }, sizes: { [old.size]: 8 }, breakpoints: { [old.breakpoint]: 800 },
}
const project = { schemaVersion: 1, foundations,
  entities: { button: { id: 'button', kind: 'component', name: 'Button' } },
  versions: { 'button-1': component, 'pattern-1': { ...component, id: 'pattern-1', kind: 'pattern', regions: [region] },
    'layout-1': { ...component, id: 'layout-1', kind: 'layout', regions: [region] } } }
const workspace = {
  name: 'Test', madeBy: 'Test', project, semanticColourBindings: bindings, excludedContrastPairs: [pair],
  colourLocks: colourSettings.locks, paletteNames: colourSettings.names, colourRampMethods: colourSettings.methods,
  colourDraft: { ...colourSettings, colours }, typographySettings, dimensionsSettings: dimensionSettings,
  colourHistory: [{ savedAt: at, colours, settings: colourSettings, publication: { at, acknowledgedFailures: 0 } }],
  typographyHistory: [{ savedAt: at, publishedAt: at, styles: foundations.typography, settings: typographySettings }],
  typographyDraft: { styles: foundations.typography, settings: typographySettings },
  dimensionsHistory: [{ savedAt: at, publishedAt: at, settings: dimensionSettings }],
  dimensionsDraft: { settings: dimensionSettings, baseline: { spacing: foundations.spacing, radii: foundations.radii, sizes: foundations.sizes } },
  elevationHistory: [{ savedAt: at, publishedAt: at, entries: [entry], baseline: [entry], values: foundations.elevation }],
  elevationDraft: { entries: [entry], baseline: [entry] },
  simpleFoundationHistory: {
    icons: [{ savedAt: at, publishedAt: at, values: foundations.icons, iconSettings }],
    breakpoints: [{ savedAt: at, publishedAt: at, values: foundations.breakpoints }],
  },
  simpleFoundationDrafts: { icons: { values: foundations.icons, iconSettings } },
  componentDrafts: { button: { version: component, name: 'Button draft' } },
  firstSystemVersion: { savedAt: at, project },
}

test('cleans every foundation and keeps references aligned across working and published versions', () => {
  const next = cleanWorkspaceTokenNames(workspace)
  const f = next.project.foundations
  assert.equal(f.colours[clean.colour], '#fff')
  assert.equal(f.colours[old.colour], undefined)
  assert.equal(f.colours[clean.shade], '#FFF')
  assert.deepEqual(f.typography, { [clean.type]: typeStyle })
  assert.deepEqual(f.elevation, { [clean.elevation]: shadow })
  assert.deepEqual(f.icons, { [clean.icon]: svg })
  assert.deepEqual(f.spacing, { [clean.spacing]: 8 })
  assert.deepEqual(f.radii, { [clean.radius]: 8 })
  assert.deepEqual(f.sizes, { [clean.size]: 8 })
  assert.deepEqual(f.breakpoints, { [clean.breakpoint]: 800 })
  assert.deepEqual(next.semanticColourBindings[clean.colour], { light: clean.shade, dark: clean.locked, background: clean.background })
  assert.deepEqual(next.excludedContrastPairs, [JSON.stringify([clean.colour, clean.background])])
  assert.deepEqual(next.colourLocks, [clean.locked])
  assert.deepEqual(next.paletteNames, { brand: 'Brand' })
  assert.deepEqual(next.colourRampMethods, { brand: 'srgb' })
  assert.deepEqual(next.typographyDraft.settings.styleSettings, { [clean.type]: typographySettings.styleSettings[old.type] })
  assert.deepEqual(next.dimensionsDraft.settings.mappings.radii, { [clean.radius]: 'md' })
  assert.deepEqual(next.dimensionsDraft.baseline.sizes, { [clean.size]: 8 })
  assert.equal(next.elevationDraft.baseline[0].darkSurface, clean.background)
  assert.equal(next.elevationHistory[0].entries[0].layers[0].colour, clean.shade)
  assert.equal(next.simpleFoundationDrafts.icons.iconSettings.details[clean.icon].category, 'Actions')
  const button = next.project.versions['button-1']
  assert.equal(button.properties.label.value, old.colour)
  for (const [binding, kind] of [['color', 'colour'], ['padding', 'spacing'], ['radius', 'radius'], ['size', 'size'], ['type', 'type'], ['shadow', 'elevation']]) {
    assert.equal(button.properties[binding].token, clean[kind])
  }
  assert.equal(button.properties.icon.value, clean.icon)
  assert.equal(button.editor.cells.cell.color.token, clean.colour)
  assert.equal(JSON.parse(button.editor.accepted.colour.signature)[0].token, clean.colour)
  assert.equal(next.componentDrafts.button.version.properties.icon.value, clean.icon)
  assert.equal(next.firstSystemVersion.project.versions['button-1'].properties.color.token, clean.colour)
  assert.deepEqual(next.project.versions['pattern-1'].regions[0].items, region.items)
  assert.equal(next.project.versions['layout-1'].regions[0].base.gap, clean.spacing)
  assert.equal(next.project.versions['layout-1'].regions[0].responsive[0].from, clean.breakpoint)
  assert.equal(next.colourHistory[0].publication.at, at)
  const release = publishedFoundationState(next)
  assert.equal(release.project.foundations.colours[clean.colour], '#FFF')
  assert.equal(release.project.foundations.icons[clean.icon], svg)
  assert.equal(release.project.foundations.spacing[clean.spacing], 8)
  assert.equal(next.tokenNameConflicts, undefined)
  assert.equal(cleanWorkspaceTokenNames(next), next)
})

test('merges equivalent entries and preserves conflicts and their bindings in every snapshot', () => {
  const next = cleanWorkspaceTokenNames({
    ...workspace,
    project: { ...project, foundations: { ...foundations,
      colours: { ...colours, [clean.colour]: '#FFFFFF', [clean.shade]: '#FFFFFF' },
      spacing: { ...foundations.spacing, [clean.spacing]: 12 },
    } },
    semanticColourBindings: { ...bindings,
      [clean.colour]: { ...mapping, light: clean.shade },
    },
    colourHistory: [{ ...workspace.colourHistory[0],
      colours: { ...colours, [clean.background]: '#456789' },
    }],
  })
  assert.equal(next.project.foundations.colours[old.colour], undefined)
  assert.equal(next.project.foundations.colours[clean.colour], '#FFFFFF')
  assert.equal(Object.keys(next.semanticColourBindings).length, 1)
  assert.deepEqual(next.project.foundations.spacing, { [old.spacing]: 8, [clean.spacing]: 12 })
  assert.equal(next.project.versions['button-1'].properties.padding.token, old.spacing)
  assert.equal(next.dimensionsHistory[0].settings.mappings.spacing[old.spacing], 'md')
  assert.equal(next.colourHistory[0].colours[old.background], '#123456')
  assert.equal(next.colourHistory[0].colours[clean.background], '#456789')
  assert.equal(next.semanticColourBindings[clean.colour].background, old.background)
  assert.deepEqual(next.tokenNameConflicts.map(({ category, token }) => [category, token]).sort(),
    [['colours', clean.background], ['spacing', clean.spacing]])
})

test('workspace restore persists one coordinated cleanup of saved records and drafts', t => {
  const data = new Map([['polaris.preview.workspace', JSON.stringify(workspace)]])
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  t.after(() => { if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage })
  const restored = readWorkspace()
  assert.equal(restored.project.foundations.colours[clean.colour], '#fff')
  assert.equal(readColourDraft(restored).bindings[clean.colour].light, clean.shade)
  assert.equal(readComponentDraft(restored, 'button').version.properties.icon.value, clean.icon)
  const saved = data.get('polaris.preview.workspace')
  assert.deepEqual(readWorkspace(), restored)
  assert.equal(data.get('polaris.preview.workspace'), saved)
})

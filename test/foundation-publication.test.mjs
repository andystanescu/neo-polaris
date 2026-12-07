import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'
import { foundationDocStarter } from '../src/domain/foundation-docs.ts'
import { docSections, docWrittenBlocks } from '../src/domain/documentation.ts'
import { resolveComposition } from '../src/domain/composition.ts'
import { compositionReactDownload } from '../src/domain/react-export.ts'
import { openDimensions } from '../src/domain/dimensions.ts'
import { elevationValues, starterElevation } from '../src/domain/elevation.ts'
import { phaseOneProject as project, phaseOneEntries } from '../src/fixtures/phase-one.ts'
import { reviewColourPublication } from '../src/domain/colour-publication.ts'
import { mapStarterColours } from '../src/app/onboarding-import.ts'

const workspace = { name: 'Test', madeBy: 'Test', project }
const date = '2026-11-01T00:00:00Z'
const newer = '2026-11-02T00:00:00Z'
const draftDate = '2026-11-03T00:00:00Z'
const colourSettings = { locks: [], methods: {}, names: {}, groups: {} }

test('saved colours and remapped aliases do not affect composition or exports until published', () => {
  const colours = { ...project.foundations.colours, 'colour.brand.500': '#FF0000', 'colour.other.500': '#00FF00', 'colour.ink.950': '#080811' }
  const initial = { savedAt: date, colours, settings: { ...colourSettings, bindings: {
    'colour.action.fill': { light: 'colour.brand.500', dark: 'colour.ink.950' },
  } }, publication: { at: date, acknowledgedFailures: 0 } }
  const draft = { savedAt: newer, colours, settings: { ...colourSettings, bindings: {
    'colour.action.fill': { light: 'colour.other.500', dark: 'colour.other.500' },
  } } }
  const dimensions = { savedAt: date, publishedAt: date, settings: openDimensions(project.foundations) }
  const input = { ...workspace, semanticColourBindings: draft.settings.bindings, colourHistory: [draft, initial], dimensionsHistory: [dimensions] }
  assert.deepEqual(publishedFoundationState(workspace).project.foundations.colours, {})
  const release = publishedFoundationState(input)
  assert.equal(resolveComposition(release.project, phaseOneEntries.component).element.styles.backgroundColor, '#FF0000')
  assert.equal(release.bindings['colour.action.fill'].dark, 'colour.ink.950')
  const button = project.versions[phaseOneEntries.component.versionId]
  const entity = project.entities[phaseOneEntries.component.entityId]
  const exported = compositionReactDownload(release.project, button, entity, release.bindings).source
  assert.match(exported, /#FF0000/)
  assert.match(exported, /#080811/)
  assert.doesNotMatch(exported, /#00FF00/)
  const published = { ...draft, publication: { at: draftDate, acknowledgedFailures: 0 } }
  const next = publishedFoundationState({ ...input, colourHistory: [published, initial] })
  assert.equal(resolveComposition(next.project, phaseOneEntries.component).element.styles.backgroundColor, '#00FF00')
})

test('composition uses only published dimensions and breakpoints, and other foundations use their published values', () => {
  const dimensionSettings = openDimensions(project.foundations)
  const entry = starterElevation.find(item => item.level === 3)
  const published = { savedAt: date, publishedAt: date }
  const nextDimensions = { savedAt: newer, settings: { ...dimensionSettings, base: 8 } }
  const input = { ...workspace, project: { ...project, foundations: { ...project.foundations,
    typography: { body: { fontSize: 42 } }, elevation: { [entry.id]: 'none' }, icons: { close: 'Unpublished' },
    breakpoints: { 'breakpoint.wide': 1000 }, spacing: { 'spacing.action': 100 } } },
    dimensionsHistory: [nextDimensions, { ...published, settings: dimensionSettings }],
    typographyHistory: [{ savedAt: newer, styles: { body: { fontSize: 42 } } }, { ...published, styles: { body: { fontSize: 16 } } }],
    elevationHistory: [{ savedAt: newer, entries: [], baseline: [] }, { ...published, entries: [entry], baseline: [], values: elevationValues([entry], project.foundations) }],
    simpleFoundationHistory: { icons: [{ savedAt: newer, values: { close: 'Unpublished' } }, { ...published, values: { close: 'Released' } }],
      breakpoints: [{ savedAt: newer, values: { 'breakpoint.wide': 1000 } }, { ...published, values: { 'breakpoint.wide': 768 } }] },
  }
  const release = publishedFoundationState(input)
  assert.equal(release.project.foundations.spacing['spacing.action'], 16)
  assert.equal(release.project.foundations.breakpoints['breakpoint.wide'], 768)
  assert.equal(release.project.foundations.typography.body.fontSize, 16)
  assert.equal(release.project.foundations.icons.close, 'Released')
  assert.match(release.project.foundations.elevation[entry.id], /0px 12px 32px/)
  assert.ok(release.darkElevation[entry.id])
  const next = publishedFoundationState({ ...input, dimensionsHistory: [{ ...nextDimensions, publishedAt: draftDate }, ...input.dimensionsHistory] })
  assert.equal(next.project.foundations.spacing['spacing.action'], 32)
})

test('onboarding starter colour bindings validate for explicit publication without changing their values', () => {
  const draft = mapStarterColours(workspace)
  const version = { savedAt: date, colours: draft.project.foundations.colours,
    settings: { ...colourSettings, bindings: draft.semanticColourBindings } }
  assert.equal(reviewColourPublication(version, project).incomplete, false)
  assert.equal(draft.project.foundations.colours['colour.action.fill'], project.foundations.colours['colour.action.fill'])
  assert.equal(publishedFoundationState(draft).project.foundations.colours['colour.action.fill'], undefined)
})

test('all six foundations provide starter guidance while preserving existing content and exact references', () => {
  for (const name of ['Colours', 'Typography', 'Dimensions', 'Elevation', 'Icons', 'Breakpoints']) {
    const starter = foundationDocStarter(name, {}, () => false)
    assert.ok(docSections.every(({id}) => starter[id]?.[0].body.trim()))
    assert.ok(docSections.every(({id}) => !/#foundations|React|Figma/.test(starter[id][0].body)))
  }
  const curated = [{ id: 'intro', label: 'Custom', body: 'The existing guidance.' }]
  const defaults = foundationDocStarter('Dimensions', { overview: curated }, id => id === 'anatomy')
  assert.equal(defaults.overview, curated)
  assert.equal(defaults.anatomy, undefined)
  assert.deepEqual(docWrittenBlocks('content', { written: { content: [] } }, defaults), [])
})

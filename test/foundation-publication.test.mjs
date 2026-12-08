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
import { brandLogo, brandingIssues, brandingReactSource, brandingTokens, emptyBranding, logoColourReview,
  logoPaints, resolvedLogoPaints, suggestLogoToken } from '../src/domain/branding.ts'

const workspace = { name: 'Test', madeBy: 'Test', project }
const date = '2026-11-01T00:00:00Z'
const newer = '2026-11-02T00:00:00Z'
const draftDate = '2026-11-03T00:00:00Z'
const colourSettings = { locks: [], methods: {}, names: {}, groups: {} }

test('branding releases keep saved logo edits separate and fall back to the light artwork in dark mode', () => {
  const light = { id: 'primary-asset', filename: 'logo.svg', width: 192, height: 48 }
  const dark = { id: 'dark-asset', filename: 'logo-dark.svg', width: 192, height: 48 }
  const branding = { ...emptyBranding, name: 'Example', alt: 'Example company', width: 160, clearSpace: 8, artwork: { light },
    small: { ...light, id: 'small-asset', width: 48 } }
  const saved = { savedAt: newer, branding: { ...branding, width: 180, artwork: { light, dark } } }
  assert.equal(publishedFoundationState({ ...workspace, brandingHistory: [saved] }).branding, undefined)
  const previous = { savedAt: date, publishedAt: date, branding }
  const live = publishedFoundationState({ ...workspace, brandingHistory: [saved, previous] }).branding
  assert.equal(live.branding.width, 160)
  assert.equal(brandLogo(live.branding, 'dark'), light)
  const next = publishedFoundationState({ ...workspace, brandingHistory: [{ ...saved, publishedAt: draftDate }, previous] }).branding
  assert.equal(next.branding.width, 180)
  assert.equal(brandLogo(next.branding, 'dark'), dark)
  assert.equal(brandLogo({ ...branding, artwork: { dark } }, 'light'), undefined)
  assert.equal(brandingIssues(emptyBranding).filter(Boolean).length, 3)
  assert.equal(brandingIssues(branding).filter(Boolean).length, 0)

  const source = brandingReactSource(branding, { light: { src: 'data:image/svg+xml;base64,PHN2Zy8+', width: 192, height: 48 } })
  assert.match(source, /data:image\/svg\+xml;base64,PHN2Zy8\+/)
  assert.match(source, /"clearSpace": 8/)
  assert.doesNotMatch(source, /primary-asset|indexedDB/)
})

test('branding prefers exact semantic matches, keeps close colours until confirmed, and falls back when a token disappears', () => {
  const tokens = brandingTokens({ 'colour.ink.900': '#123', 'colour.ink.50': '#fff', 'colour.text.primary': '#123' }, {
    'colour.text.primary': { light: 'colour.ink.900', dark: 'colour.ink.50' },
  })
  const light = { id: 'wordmark', filename: 'wordmark.svg', width: 100, height: 32,
    analysis: { bytes: 128, paints: { '#112233': 2, '#112234': 1 }, text: false, thinStroke: false } }
  const small = { ...light, id: 'mark', analysis: { ...light.analysis, paints: { '#112233': 1 } } }
  const branding = { ...emptyBranding, artwork: { light }, small,
    matches: { '#112233': { token: 'colour.text.primary', automatic: true } } }
  assert.equal(suggestLogoToken('#112233', tokens).token, 'colour.text.primary')
  assert.equal(suggestLogoToken('#112233', tokens).distance, 0)
  assert.ok(suggestLogoToken('#112234', tokens).distance > 0)
  assert.equal(suggestLogoToken('#FF0000', tokens), undefined)
  assert.deepEqual([...logoPaints(branding)], [['#112233', 3], ['#112234', 1]])
  assert.deepEqual([...logoPaints(branding, 'small')], [['#112233', 1]])
  assert.deepEqual(resolvedLogoPaints(branding, tokens, 'dark'), { '#112233': '#FFFFFF' })
  assert.equal(logoColourReview('#112234', branding, tokens).dark, '#112234')
  assert.equal(logoColourReview('#112233', branding, {}).dark, '#112233')
})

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

test('legacy published icons do not acquire unpublished icon metadata', () => {
  const release = publishedFoundationState({ ...workspace, project: { ...project, iconDetails: {
    close: { label: 'Working name', sizeOverrides: { 18: 16 } },
  } }, simpleFoundationHistory: { icons: [{ savedAt: date, publishedAt: date, values: { close: 'Released icon' } }] } })
  assert.equal(release.project.foundations.icons.close, 'Released icon')
  assert.equal(release.project.iconDetails, undefined)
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
  for (const name of ['Colours', 'Typography', 'Dimensions', 'Elevation', 'Icons', 'Branding', 'Breakpoints']) {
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

import assert from 'node:assert/strict'
import test from 'node:test'
import { paletteTokens, splitColours } from '../src/domain/colours.ts'
import { removeSemanticColours, semanticColourGroups, semanticPrimitiveUsage, summariseBackgroundContrast } from '../src/domain/semantic-colour-groups.ts'
import { healthStatus, scanWorkspace } from '../src/domain/health.ts'
import { phaseOneEntries, phaseOneProject } from '../src/fixtures/phase-one.ts'

const swatches = { 'colour.neutral.50': '#FFFFFF', 'colour.neutral.100': '#EEEEEE', 'colour.neutral.900': '#000000' }
const shades = (light, dark = light) => ({ light: `colour.neutral.${light}`, dark: `colour.neutral.${dark}` })

test('removes a semantic token or group and clears only its related contrast settings', () => {
  const background = 'colour.bg.surface', raised = 'colour.bg.raised', text = 'colour.text.primary'
  const removedPair = JSON.stringify([text, background]), retainedPair = JSON.stringify([text, raised])
  const initial = {
    colours: { ...swatches, [background]: '#FFFFFF', [raised]: '#EEEEEE', [text]: '#000000' },
    bindings: { [background]: shades(50), [raised]: shades(100), [text]: { ...shades(900), background } },
    groups: { bg: 'Custom backgrounds', text: 'Text' },
    excludedPairs: [removedPair, retainedPair],
  }
  const single = removeSemanticColours(initial, [background])
  assert.equal(single.colours[background], undefined)
  assert.equal(single.bindings[background], undefined)
  assert.deepEqual(single.bindings[text], shades(900))
  assert.deepEqual(single.excludedPairs, [retainedPair])
  assert.deepEqual(single.groups, initial.groups)
  const group = removeSemanticColours(initial, [background, raised], 'bg')
  assert.deepEqual(group.colours, { ...swatches, [text]: '#000000' })
  assert.deepEqual(group.groups, { text: 'Text' })
  assert.deepEqual(group.excludedPairs, [])
  assert.equal(initial.bindings[text].background, background)
})

test('palette usage lists each semantic token once and keeps only mappings to the requested shades', () => {
  const bindings = {
    'colour.text.primary': shades(900, 50),
    'colour.text.secondary': shades(100, 900),
    'colour.icon.default': shades(900),
    'colour.icon.other-palette': { light: 'colour.navy.900', dark: 'colour.neutral.50' },
    'colour.icon.legacy': { darkDirect: '#000000' },
    'colour.removed.token': shades(900),
  }
  const tokens = ['colour.text.primary', 'colour.text.secondary', 'colour.icon.default', 'colour.icon.other-palette', 'colour.icon.legacy']

  assert.deepEqual(semanticPrimitiveUsage(paletteTokens('neutral'), tokens, bindings), [
    { token: 'colour.text.primary', ...shades(900, 50) },
    { token: 'colour.text.secondary', ...shades(100, 900) },
    { token: 'colour.icon.default', ...shades(900) },
    { token: 'colour.icon.other-palette', light: undefined, dark: 'colour.neutral.50' },
  ])
  assert.deepEqual(semanticPrimitiveUsage(paletteTokens('navy'), tokens, bindings), [
    { token: 'colour.icon.other-palette', light: 'colour.navy.900', dark: undefined },
  ])
  assert.deepEqual(semanticPrimitiveUsage(new Set(['colour.neutral.950']), tokens, bindings), [])
})

test('groups imported semantic colours by prefix and keeps saved empty groups selectable', () => {
  const colours = {
    'colour.text.primary': '#14213A', 'colour.bg/surface': '#FFFFFF', 'colour.text/disabled': '#CCCCCC',
    'colour.navy.900': '#14213A', 'colour.outline': '#000000',
  }
  const semantic = new Map(splitColours(colours).semantic)
  const names = JSON.parse(JSON.stringify({ chart: 'Charts' }))
  const { groups } = semanticColourGroups(semantic, colours, {}, names, phaseOneProject)

  assert.deepEqual(groups.map(({ prefix, name, tokens }) => [prefix, name, tokens]), [
    ['bg', 'Background', ['colour.bg/surface']],
    ['text', 'Text', ['colour.text.primary', 'colour.text/disabled']],
    ['chart', 'Charts', []],
    ['', 'Other', ['colour.outline']],
  ])
})

test('review views use mode contrast, missing mappings and direct component usage', () => {
  const colours = {
    ...swatches,
    'colour.bg.surface': '#FFFFFF', 'colour.text.primary': '#000000', 'colour.text.disabled': '#EEEEEE',
    'colour.action.text': '#FFFFFF', 'colour.action.fill': '#14213A', 'colour.icon.notice': '#14213A',
  }
  const bindings = {
    'colour.bg.surface': shades(50), 'colour.text.primary': shades(900, 100), 'colour.text.disabled': shades(100),
    'colour.action.text': shades(50), 'colour.action.fill': shades(900), 'colour.icon.notice': shades(900, 950),
  }
  const pattern = phaseOneProject.versions[phaseOneEntries.pattern.versionId]
  const project = { ...phaseOneProject, versions: { ...phaseOneProject.versions, [pattern.id]: {
    ...pattern, properties: { colour: { kind: 'colours', token: 'colour.icon.notice' } },
  } } }
  const result = semanticColourGroups(new Map(splitColours(colours).semantic), colours, bindings, {}, project)

  assert.deepEqual(result.needsAttention, ['colour.text.primary', 'colour.icon.notice'])
  assert.equal(result.unmapped, 1)
  assert.equal(result.groups.find(group => group.prefix === 'text').review, 1)
  assert.deepEqual(result.unused, ['colour.bg.surface', 'colour.text.primary', 'colour.text.disabled', 'colour.icon.notice'])
  assert.equal(result.patternsOnly, 1)
})

test('mapping rows use their paired backgrounds and count each component once', () => {
  const colours = {
    ...swatches,
    'colour.bg/brand': '#000000', 'colour.bg.surface': '#FFFFFF', 'colour.bg.subtle': '#FFFFFF',
    'colour.text.on-brand': '#FFFFFF', 'colour.text.disabled': '#EEEEEE', 'colour.navy.900': '#000000',
  }
  const bindings = {
    'colour.bg/brand': shades(900), 'colour.bg.surface': shades(50), 'colour.bg.subtle': shades(50),
    'colour.text.on-brand': shades(50, 900), 'colour.text.disabled': shades(100),
  }
  const button = phaseOneProject.versions[phaseOneEntries.component.versionId]
  const props = { text: { kind: 'colours', token: 'colour.text.on-brand' } }
  const project = { ...phaseOneProject, versions: {
    first: { ...button, properties: props },
    second: { ...button, id: 'second', properties: { ...props, duplicate: props.text } },
  } }
  const { reviews, dark } = semanticColourGroups(new Map(splitColours(colours).semantic), colours, bindings, {}, project)
  const review = reviews.get('colour.text.on-brand')

  assert.equal(review.background, 'colour.bg/brand')
  assert.deepEqual(review.ratios, [21, 1])
  assert.deepEqual(review.alternates, [])
  assert.deepEqual([...review.components], [button.entityId])
  assert.equal(dark['colour.text.on-brand'], '#000000')
  assert.equal(reviews.get('colour.text.disabled').exempt, true)
})

test('Checked on uses the chosen background and declares it for the audit if needed', () => {
  const colours = {
    ...swatches,
    'colour.bg.surface': '#FFFFFF', 'colour.bg/subtle': '#000000', 'colour.bg.canvas': '#FFFFFF', 'colour.bg.brand': '#000000',
    'colour.text.primary': '#000000', 'colour.text.disabled': '#FFFFFF',
  }
  const entries = new Map(splitColours(colours).semantic)
  const bindings = {
    'colour.bg.surface': shades(50), 'colour.bg/subtle': shades(900), 'colour.bg.canvas': shades(50), 'colour.bg.brand': shades(900),
    'colour.text.primary': shades(900), 'colour.text.disabled': shades(50),
  }
  const baseline = semanticColourGroups(entries, colours, bindings, {}, phaseOneProject)
  assert.equal(baseline.blockers.size, 0)
  assert.deepEqual(baseline.needsAttention, ['colour.text.primary'])
  assert.deepEqual(baseline.reviews.get('colour.text.primary').alternates, [
    { background: 'colour.bg/subtle', ratio: 1 }, { background: 'colour.bg.canvas', ratio: 21 },
  ])

  const customBindings = JSON.parse(JSON.stringify({ ...bindings, 'colour.text.primary': { ...shades(900), background: 'colour.bg/subtle' } }))
  const custom = semanticColourGroups(entries, colours, customBindings, {}, phaseOneProject)
  assert.equal(custom.blockers.size, 0)
  assert.equal(custom.reviews.get('colour.text.primary').defaultBackground, 'colour.bg.surface')
  assert.deepEqual(custom.reviews.get('colour.text.primary').ratios, [1, 1])
  assert.deepEqual(custom.reviews.get('colour.text.primary').alternates, [{ background: 'colour.bg.canvas', ratio: 21 }])
  assert.deepEqual(custom.backgroundChecks, baseline.backgroundChecks)
  assert.equal(baseline.backgroundChecks.some(check => check.background === 'colour.bg.brand'), false)

  const explicit = semanticColourGroups(entries, colours, {
    ...bindings, 'colour.text.primary': { ...shades(900), background: 'colour.bg.brand' },
  }, {}, phaseOneProject)
  assert.equal(explicit.backgroundChecks.filter(check => check.background === 'colour.bg.brand').length, 2)
  assert.equal(explicit.blockers.size, 0)
})

test('Home reports semantic WCAG AA warnings in their affected modes', () => {
  const colours = {
    ...swatches, 'colour.bg.surface': '#FFFFFF', 'colour.bg/subtle': '#FFFFFF', 'colour.bg.pressed': '#000000',
    'colour.text.primary': '#000000', 'colour.text.disabled': '#FFFFFF',
  }
  const bindings = {
    'colour.bg.surface': shades(50), 'colour.bg/subtle': shades(50, 900),
    'colour.bg.pressed': { light: 'colour.neutral.50' },
    'colour.text.primary': shades(900), 'colour.text.disabled': shades(50),
  }
  const project = { ...phaseOneProject, entities: {}, versions: {}, foundations: { ...phaseOneProject.foundations, colours } }
  const entries = new Map(splitColours(colours).semantic)
  const result = semanticColourGroups(entries, colours, bindings, {}, project)
  const summary = summariseBackgroundContrast(result.backgroundChecks)
  assert.deepEqual([...result.blockers], ['colour.bg.pressed'])
  assert.equal(summary.passed, 4)
  assert.equal(summary.unavailable, 1)
  assert.deepEqual(summary.failures, [{ foreground: 'colour.text.primary', background: 'colour.bg/subtle', mode: 'dark',
    foregroundShade: 'colour.neutral.900', backgroundShade: 'colour.neutral.900', ratio: 1, threshold: 4.5 }])

  const home = scanWorkspace(project, bindings)
  assert.deepEqual(home.backgroundContrast, summary)
  assert.equal(home.totals.fails, 0)
  assert.equal(home.totals.warnings, 1)
  assert.deepEqual(home.findings.map(({ area, severity, title, detail, href }) => ({ area, severity, title, detail, href })), [{
    area: 'colours', severity: 'warnings', title: 'text/primary is 1.00:1 on bg/subtle',
    detail: 'Dark mode. WCAG AA requires 4.5:1.', href: '#foundations/colours/colour.text.primary',
  }])
  assert.deepEqual(scanWorkspace({ ...project, foundations: { ...project.foundations, colours: swatches } }).findings, [])
  const excluded = scanWorkspace(project, bindings, undefined, [], [JSON.stringify(['colour.text.primary', 'colour.bg/subtle'])])
  assert.deepEqual(excluded.findings, [])
})

test('Not allowed pairs do not warn in the Semantic row, alternates, or Needs attention', () => {
  const foreground = 'colour.text.primary', surface = 'colour.bg.surface', alternate = 'colour.bg.subtle'
  const colours = { ...swatches, [foreground]: '#000000', [surface]: '#000000', [alternate]: '#000000' }
  const bindings = { [foreground]: shades(900), [surface]: shades(900), [alternate]: shades(900) }
  const { semantic, palettes } = splitColours(colours)
  const exclusions = [JSON.stringify([foreground, surface]), JSON.stringify([foreground, alternate])]
  const result = semanticColourGroups(new Map(semantic), colours, bindings, {}, phaseOneProject, palettes, exclusions)
  assert.equal(result.reviews.get(foreground).excluded, true)
  assert.deepEqual(result.reviews.get(foreground).ratios, [undefined, undefined])
  assert.deepEqual(result.reviews.get(foreground).alternates, [])
  assert.deepEqual(result.reviews.get(foreground).contrastWarnings, [])
  assert.deepEqual(result.backgroundChecks, [])
  assert.deepEqual(result.needsAttention, [])
  assert.equal(result.blockers.size, 0)

  const restored = semanticColourGroups(new Map(semantic), colours, bindings, {}, phaseOneProject, palettes, exclusions.slice(1))
  assert.equal(restored.reviews.get(foreground).excluded, false)
  assert.deepEqual(restored.reviews.get(foreground).ratios, [1, 1])
  assert.deepEqual(restored.reviews.get(foreground).contrastWarnings.map(check => check.background), [surface, surface])
  assert.deepEqual(restored.needsAttention, [foreground])
})

test('lists saved Open calls as decisions without changing area health', () => {
  const project = { ...phaseOneProject, entities: {}, versions: {}, foundations: { ...phaseOneProject.foundations, colours: swatches } }
  const scan = scanWorkspace(project, {}, { written: { decisions: [
    { id: 'open', label: 'Pick a curve', body: 'Compare the palette curves.' },
    { id: 'empty', label: 'Empty', body: ' ' },
  ] } })
  const colours = scan.areas.find(area => area.id === 'colours')
  assert.equal(scan.totals.decisions, 1)
  assert.equal(colours.counts.decisions, 1)
  assert.equal(healthStatus(colours.counts), 'Healthy')
  assert.deepEqual(scan.findings, [{ id: 'colour-decision:open', area: 'colours', category: 'foundations', group: 'documentation',
    location: 'Colours › Docs · Published version', severity: 'decisions',
    title: 'Pick a curve', detail: 'Compare the palette curves.', href: '#library/colours-doc/decisions' }])
})

test('assigns size and documentation findings to Foundations and keeps entity categories distinct', () => {
  const { findings } = scanWorkspace({ ...phaseOneProject,
    foundations: { ...phaseOneProject.foundations, spacing: { 'spacing.bad': -1 }, radii: { 'radius.bad': -1 } },
    entities: { ...phaseOneProject.entities, draftPattern: { id: 'draftPattern', kind: 'pattern', name: 'Draft pattern' },
      draftLayout: { id: 'draftLayout', kind: 'layout', name: 'Draft layout' } },
  }, {}, undefined, [
    { id: 'examples', title: 'Examples', status: 'missing', source: 'draft', href: '#foundations/colours/docs/examples' },
    { id: 'examples', title: 'Examples', status: 'review', source: 'published', href: '#library/colours-doc/examples' },
    { id: 'overview', title: 'Overview', status: 'missing', source: 'saved', href: '#foundations/colours/docs/overview' },
  ])
  const lookup = id => findings.find(finding => finding.id === id)
  assert.deepEqual(findings.filter(finding => finding.title.includes('.bad')).map(({ category, group }) => [category, group]),
    [['foundations', 'size'], ['foundations', 'size']])
  assert.equal(lookup('colour-doc:draft:examples').group, 'documentation')
  assert.match(lookup('colour-doc:draft:examples').location, /Current draft/)
  assert.equal(lookup('colour-doc:published:examples').href, '#library/colours-doc/examples')
  assert.match(lookup('colour-doc:published:examples').location, /Published version/)
  assert.match(lookup('colour-doc:saved:overview').location, /Current saved version/)
  assert.equal(lookup('entity:draftPattern').category, 'patterns')
  assert.equal(lookup('entity:draftLayout').category, 'layouts')
  assert.equal(findings.some(finding => finding.category === 'components' && finding.group === 'size'), true)
})

test('requires a defined primitive in each mode and excludes semantic tokens from the palette choices', () => {
  const colours = { ...swatches, 'colour.text.legacy': '#000000', 'colour.text.alias': '#000000', 'colour.tricky.500': '#FFFFFF' }
  const entries = new Map([...splitColours(colours).semantic, ['colour.tricky.500', '#FFFFFF']])
  const bindings = {
    'colour.text.legacy': { light: 'colour.neutral.900', darkDirect: '#000000' },
    'colour.text.alias': { light: 'colour.text.legacy', dark: 'colour.tricky.500' },
    'colour.tricky.500': shades(50),
  }
  const result = semanticColourGroups(entries, colours, bindings, {}, phaseOneProject)
  assert.deepEqual([...result.blockers], ['colour.text.legacy', 'colour.text.alias'])
  assert.equal(result.light['colour.text.legacy'], '#000000')
  assert.equal(result.dark['colour.text.legacy'], undefined)
  assert.equal(result.light['colour.text.alias'], undefined)
  assert.equal(result.primitiveColours.has('colour.tricky.500'), false)
  assert.equal(result.palettes.length, 1)
})

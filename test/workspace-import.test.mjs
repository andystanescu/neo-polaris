import assert from 'node:assert/strict'
import test from 'node:test'
import { colourReactSource, lockedShadeTokens, resolveSemanticColours } from '../src/domain/colours.ts'
import { emptyWorkspaceProject, mergeImportedColourBindings, readJsonTokenFiles, rebaseColourDraftAfterImport, reconcileJsonTokenFiles, reviewImportedColourMappings } from '../src/domain/workspace-import.ts'
import { getImportJobs, getReviewAreas } from '../src/app/onboarding-import.ts'
import { scanWorkspace } from '../src/domain/health.ts'
import { semanticColourGroups } from '../src/domain/semantic-colour-groups.ts'
import { groupFoundationTokens } from '../src/domain/catalogue.ts'

const colour = value => ({ $type: 'color', $value: value })
const dimension = value => ({ $type: 'dimension', $value: { value, unit: 'px' } })
const json = (name, tokens) => new File([JSON.stringify(tokens)], name)
const read = (files, existing) => readJsonTokenFiles(files, new AbortController().signal, existing)

test('imports platform inventory base styles, dimensions, and semantic modes while explaining source references', async () => {
  const root = value => [{ value, selector: [':root,\n[data-theme="light"]'] }]
  const { reviewed, errors } = await read([json('platform-design-inventory.json', {
    schemaVersion: 1,
    primitives: { '--colour-sand-50': root('#fff'), '--colour-sand-950': root('#111') },
    semanticTokens: { '--bg-canvas': [...root('var(--colour-sand-50)'),
      { value: 'var(--colour-sand-950)', selector: ['[data-theme="dark"]'] }],
      '--bg-page': root('var(--bg-canvas)') },
    foundations: {
      tokens: { '--font-family-heading': root('"Inter", sans-serif'), '--space-200': root('16px'),
        '--hero-space-after': [...root('var(--space-200)'), { value: '4px', selector: ['@media (max-width: 600px)', ':root'] }],
        '--radius-md': root('8px'), '--layout-content-width': root('1280px') },
      typographyClasses: { '.heading-large': [
        { context: [], declarations: { 'font-family': 'var(--font-family-heading)', 'font-size': '32px', 'line-height': '1.2' } },
        { context: ['@media (max-width: 600px)'], declarations: { 'font-size': '24px' } },
      ] },
      brandAndIcons: { assets: ['public/icon.svg'] },
    },
    components: [{ name: 'Header', source: 'src/header.tsx' }],
  })])
  assert.deepEqual(errors, [])
  const result = reconcileJsonTokenFiles(reviewed)
  const areas = getReviewAreas(result.foundations, false, result.colourModes)
  const selected = new Set(areas.flatMap(area => area.items.map(item => item.id)))
  const project = getImportJobs(areas, selected, false).reduce((draft, job) => job.run(draft), emptyWorkspaceProject)
  assert.deepEqual(project.foundations.typography['typography.heading.large'],
    { fontFamily: '"Inter", sans-serif', fontSize: 32, lineHeight: 1.2 })
  assert.equal(project.foundations.spacing['spacing.hero-space-after'], 16)
  assert.equal(project.foundations.radii['radius.md'], 8)
  assert.equal(project.foundations.sizes['size.layout-content-width'], 1280)
  assert.deepEqual(mergeImportedColourBindings(result, selected, {}, {}, project.foundations.colours)['colour.bg.page'],
    { light: 'colour.sand.50', dark: 'colour.sand.950' })
  assert.equal(result.skipped, 0)
  assert.match(result.notes.map(note => note.reason).join(' '), /Contextual overrides.*source references/)
  assert.deepEqual(result.missingAssets, ['public/icon.svg'])
})

test('imports the grouped platform inventory without treating provenance as tokens', async () => {
  const { reviewed, errors } = await read([json('platform-design-inventory.json', {
    schemaVersion: 2, name: 'Platform inventory',
    primitives: { colour: { '--colour-sand-50': { value: '#fff', source: 'globals.css' },
      '--colour-sand-950': { value: '#111', source: 'globals.css' } } },
    semanticTokens: { modes: ['light', 'dark'], colour: { '--bg-canvas': { light: '#fff', dark: '#111', source: 'globals.css' } } },
    foundations: { spacing: { '--space-200': { value: '16px' } }, typography: {
      tokens: { '--font-family-body': { value: 'Inter, sans-serif' } },
      classes: { '.body-default': [{ context: [], declarations: { 'font-family': 'var(--font-family-body)', 'font-size': '16px' } }] },
    } },
    provenance: { generator: 'inventory.js', referencesWithoutCssDefinition: { '--shadow-level-1': ['button.css'] } },
  })])
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.equal(review.skipped, 0)
  assert.equal(review.foundations.spacing['spacing.200'], 16)
  assert.equal(review.foundations.typography['typography.body.default'].fontFamily, 'Inter, sans-serif')
  assert.deepEqual(review.colourModes['colour.bg.canvas'], { light: '#fff', dark: '#111' })
  assert.match(review.notes[0].reason, /referenced without shadow values/)
})

test('imports one colour token with Light and Dark values through review and persistence', async () => {
  const { reviewed, errors } = await read([
    json('system-dark.json', { surface: colour('#121212'), space: dimension(8) }),
    json('system-light.JSON', { surface: colour('#ffffff'), space: dimension(8) }),
  ])
  assert.deepEqual(errors, [])
  assert.deepEqual(reviewed.map(file => file.mode), ['dark', 'light'])
  const result = reconcileJsonTokenFiles(reviewed)
  const areas = getReviewAreas(result.foundations, false, result.colourModes)
  const colours = areas.find(area => area.id === 'colours').items
  assert.equal(colours.length, 1)
  assert.match(colours[0].label, /Light #ffffff · Dark #121212/)
  const selected = new Set(['colour.surface', 'spacing.space'])
  const project = getImportJobs(areas, selected, false).reduce((draft, job) => job.run(draft), emptyWorkspaceProject)
  const bindings = JSON.parse(JSON.stringify(mergeImportedColourBindings(result, selected)))
  assert.deepEqual(project.foundations.spacing, { 'spacing.space': 8 })
  assert.equal(resolveSemanticColours(project.foundations.colours, bindings)['colour.surface'], '#ffffff')
  assert.equal(resolveSemanticColours(project.foundations.colours, bindings, 'dark')['colour.surface'], '#121212')
})

test('preserves existing light colours and flags same-mode conflicts without picking a file order', async () => {
  const { reviewed } = await read([
    json('theme-light.json', { border: colour('#aaa'), duplicate: colour('#fff') }),
    json('brand-light.json', { border: colour('#bbb'), duplicate: colour('#FFFFFF') }),
    json('theme-dark.json', { surface: colour('#121212') }),
  ])
  const result = reconcileJsonTokenFiles(reviewed, { 'colour.surface': '#eeeeee' })
  assert.deepEqual(result.conflicts, [{ token: 'colour.border', files: ['theme-light.json', 'brand-light.json'] }])
  assert.deepEqual(result.foundations.colours, { 'colour.duplicate': '#fff', 'colour.surface': '#eeeeee' })
  const existing = { 'colour.surface': { light: 'colour.base.500' } }
  assert.deepEqual(mergeImportedColourBindings(result, new Set(), existing), existing)
  assert.deepEqual(mergeImportedColourBindings(result, new Set(['colour.surface']), existing), {
    'colour.surface': { light: 'colour.base.500', darkDirect: '#121212' },
  })
})

test('keeps readable files and accepts a manual mode assignment', async () => {
  const { reviewed, errors } = await read([
    json('base.json', { surface: colour('#fafafa') }),
    new File(['broken'], 'bad.json'),
    json('export.json', { surface: colour('#151515') }),
  ])
  assert.match(errors[0], /^bad\.json/)
  assert.equal(reviewed.length, 2)
  assert.equal(reconcileJsonTokenFiles(reviewed).conflicts.length, 1)
  reviewed[1].mode = 'dark'
  assert.deepEqual(reconcileJsonTokenFiles(reviewed).colourModes['colour.surface'], { light: '#fafafa', dark: '#151515' })
})

test('maps JSON colour modes to exact existing primitive values and respects explicit aliases', async () => {
  const existing = {
    'colour.brand.500': '#aabbcc', 'colour.brand.600': '#112233',
    'colour.neutral.50': '#ffffff', 'colour.paper.50': '#FFF',
    'colour.bg.legacy': '#123456',
  }
  const { reviewed, errors } = await read([
    json('theme.json', { bg: { shared: colour('#ABCf'), duplicate: colour('#fff'),
      alias: colour('{paper.50}'), alpha: colour('#aabbcc80'), legacy: colour('#123456') } }),
    json('theme-light.json', { text: { action: colour('#ABC'), lightOnly: colour('#abc') } }),
    json('theme-dark.json', { text: { action: colour('#112233') } }),
  ], existing)
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed, existing)
  assert.deepEqual(review.unsupported, [])
  const project = { ...emptyWorkspaceProject, foundations: { ...emptyWorkspaceProject.foundations, colours: existing } }
  const areas = getReviewAreas(review.foundations, false, review.colourModes)
  const selected = new Set(areas.flatMap(area => area.items.map(item => item.id)))
  const imported = getImportJobs(areas, selected, false).reduce((draft, job) => job.run(draft), project)
  const bindings = mergeImportedColourBindings(review, selected, {}, existing, imported.foundations.colours)
  assert.deepEqual(bindings, {
    'colour.bg.shared': { light: 'colour.brand.500', dark: 'colour.brand.500' },
    'colour.bg.alias': { light: 'colour.paper.50', dark: 'colour.paper.50' },
    'colour.text.action': { light: 'colour.brand.500', dark: 'colour.brand.600' },
    'colour.text.lightOnly': { light: 'colour.brand.500' },
  })
  assert.equal(resolveSemanticColours(imported.foundations.colours, bindings, 'dark')['colour.text.action'], '#112233')
})

test('keeps a matching prior mapping and excludes a primitive replaced in the same import', async () => {
  const existing = { 'colour.paper.50': '#fff', 'colour.neutral.50': '#fff', 'colour.brand.500': '#abc' }
  const { reviewed } = await read([
    json('theme.json', { bg: { previous: colour('#fff'), replaced: colour('#abc') }, brand: { 500: colour('#123456') } }),
  ], existing)
  const review = reconcileJsonTokenFiles(reviewed, existing)
  const bindings = { 'colour.bg.previous': { light: 'colour.paper.50', dark: 'colour.paper.50' } }
  const selected = new Set(['colour.bg.previous', 'colour.bg.replaced', 'colour.brand.500'])
  assert.deepEqual(mergeImportedColourBindings(review, selected, bindings, existing, {
    ...existing, 'colour.brand.500': '#123456',
  }), bindings)
})

test('resolves external JSON aliases with namespace wrappers and keeps conflicting aliases unmapped', async () => {
  const existing = { 'colour.beacon.500': '#aabbcc', 'colour.duplicate.500': '#AABBCC' }
  const { reviewed, errors } = await read([
    json('theme-light.json', { text: { primary: colour('{Primitives/Colours/Beacon/500}'), conflict: colour('{beacon.500}') } }),
    json('other-light.json', { text: { conflict: colour('{duplicate.500}') } }),
    json('theme-dark.json', { text: { primary: colour('{colour.duplicate.500}') } }),
  ], existing)
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed, existing)
  assert.deepEqual(review.unsupported, [])
  assert.deepEqual(mergeImportedColourBindings(review, new Set(['colour.text.primary', 'colour.text.conflict']), {}, existing), {
    'colour.text.primary': { light: 'colour.beacon.500', dark: 'colour.duplicate.500' },
  })
})

test('drops the leading color namespace from semantic colour paths while preserving primitive aliases', async () => {
  const { reviewed, errors } = await read([
    json('primitives.json', { 'color/brand/500': colour('#112233'), color: { neutral: { 50: colour('#ffffff') } } }),
    json('theme-light.json', { 'color/text/primary': colour('{color.neutral.50}'), 'text/color/accent': colour('#112233') }),
    json('theme-dark.json', { color: { text: { primary: colour('#112233') } } }),
  ], { 'colour.color.neutral.50': '#ffffff' })
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(review.unsupported, [])
  const final = review.foundations.colours
  assert.deepEqual(final, {
    'colour.brand.500': '#112233', 'colour.color.neutral.50': '#ffffff',
    'colour.text.primary': '#ffffff', 'colour.text.color.accent': '#112233',
  })
  assert.deepEqual(reviewImportedColourMappings(review, new Set(Object.keys(final)), {}, {}, final).bindings['colour.text.primary'],
    { light: 'colour.color.neutral.50', dark: 'colour.brand.500' })
})

test('resolves dot aliases to flat slash paths in the same JSON file', async () => {
  const { reviewed } = await read([json('theme.json', {
    'color/brand/500': colour('#112233'), 'color/text/link': colour('{color.brand.500}'),
  })])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(review.unsupported, [])
  const final = review.foundations.colours
  assert.deepEqual(reviewImportedColourMappings(review, new Set(Object.keys(final)), {}, {}, final).bindings['colour.text.link'],
    { light: 'colour.brand.500', dark: 'colour.brand.500' })
})

test('collapses repeated colour namespaces and resolves aliases across their spellings', async () => {
  const { reviewed, errors } = await read([
    json('theme-light.json', {
      'Colours/Color/brand/500': colour('#123456'),
      colour: { color: { icon: { default: colour('{color.brand.500}') } } },
      'color.icon.default': colour('#123456'),
      'colour/text/color/accent': colour('#456789'),
    }),
    json('theme-dark.json', { 'color/colours/colour/icon/default': colour('#fedcba') }),
  ])
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(review.unsupported, [])
  assert.deepEqual(review.conflicts, [])
  assert.deepEqual(review.foundations.colours, {
    'colour.brand.500': '#123456', 'colour.icon.default': '#123456', 'colour.text.color.accent': '#456789',
  })
  assert.deepEqual(review.colourModes['colour.icon.default'], { light: '#123456', dark: '#fedcba' })
  assert.equal(review.colourSources['colour.icon.default'].light.reference, 'colour.brand.500')
})

test('reports different values for duplicate colour names within the same file', async () => {
  const { reviewed } = await read([json('tokens.json', {
    'colour.color.icon.default': colour('#fff'),
    'color/icon/default': colour('#000'),
    colour: { color: { icon: { default: colour('#222') } } },
    'colour/icon/other': colour('#123456'),
    'colour/icon/alias': colour('{color/icon/default}'),
  })])
  const result = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(result.conflicts, [{ token: 'colour.icon.default', files: ['tokens.json'] }])
  assert.deepEqual(result.foundations.colours, { 'colour.icon.other': '#123456' })
  assert.match(result.unsupported[0]?.reason, /Cannot resolve the reference/)
})

test('normalizes and resolves equivalent aliases for every non-colour category', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1h2"/></svg>'
  const { reviewed, errors } = await read([json('all.json', {
    'spacing/Spacing/layout/tight': dimension(8),
    'spacing/layout/tight': { $type: 'dimension', $value: { value: 6, unit: 'pt' } },
    'spacing/layout/alias': { $value: '{spacing.spacing.layout.tight}' },
    'size/sizes/control/compact': dimension(32),
    'size/control/alias': '{sizes.sizes.control.compact}',
    'radius/radii/control/small': dimension(4),
    'radius/control/alias': '{radius.control.small}',
    'breakpoints/breakpoint/tablet': dimension(768),
    'breakpoint/alias': '{breakpoints.tablet}',
    'typography/typography/body/size': { $type: 'fontSize', $value: 14 },
    'typography/body/label': { $type: 'typography', $value: { fontSize: '{typography.body.size}' } },
    'shadow/elevation/card': { $type: 'shadow', $value: '0 2px 4px #000' },
    'elevation/alias': '{shadows.card}',
    'icon/icons/arrow': svg,
    'icons/alias': '{icons.icons.arrow}',
  })])
  assert.deepEqual(errors, [])
  const result = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(result.unsupported, [])
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(result.foundations.spacing, { 'spacing.layout.tight': 8, 'spacing.layout.alias': 8 })
  assert.deepEqual(result.foundations.sizes, { 'size.control.compact': 32, 'size.control.alias': 32 })
  assert.deepEqual(result.foundations.radii, { 'radius.control.small': 4, 'radius.control.alias': 4 })
  assert.deepEqual(result.foundations.breakpoints, { 'breakpoint.tablet': 768, 'breakpoint.alias': 768 })
  assert.deepEqual(result.foundations.typography, { 'typography.body.size': { fontSize: 14 }, 'typography.body.label': { fontSize: 14 } })
  assert.deepEqual(result.foundations.elevation, { 'elevation.card': '0 2px 4px #000', 'elevation.alias': '0 2px 4px #000' })
  assert.deepEqual(result.foundations.icons, { 'icons.arrow': svg, 'icons.alias': svg })
})

test('reports same-file and cross-file value conflicts without guessing from renamed aliases', async () => {
  const { reviewed } = await read([
    json('one.json', {
      'spacing/spacing/layout/tight': dimension(8), 'spacing/layout/tight': dimension(12),
      'spacing/layout/alias': '{spacing.layout.tight}', 'size/sizes/control/small': dimension(24),
      'icons/icon/arrow': '<svg />',
    }),
    json('two.json', { 'sizes/size/control/small': dimension(40), 'icon/arrow': '<svg />' }),
  ])
  const result = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(result.conflicts, [
    { token: 'spacing.layout.tight', files: ['one.json'] },
    { token: 'size.control.small', files: ['one.json', 'two.json'] },
  ])
  assert.equal(result.foundations.spacing['spacing.layout.alias'], undefined)
  assert.match(result.unsupported[0]?.reason, /Cannot resolve the reference/)
  assert.equal(Object.keys(result.foundations.icons).length, 1)
})

test('retains an existing token identifier when importing another spelling or referring to it by alias', async () => {
  const existing = { ...emptyWorkspaceProject.foundations,
    typography: { 'body.caption': { fontSize: 12 } }, sizes: { 'size.control.compact': 32 } }
  const { reviewed } = await readJsonTokenFiles([
    json('values.json', {
      'typography/typography/body/caption': { $type: 'typography', $value: { fontSize: 14 } },
      'size/control/alias': '{sizes.sizes.control.compact}',
    }),
  ], new AbortController().signal, existing.colours, {}, existing)
  const result = reconcileJsonTokenFiles(reviewed, existing.colours, [], existing)
  assert.deepEqual(result.unsupported, [])
  assert.deepEqual(result.foundations.typography, { 'body.caption': { fontSize: 14 } })
  assert.deepEqual(result.foundations.sizes, { 'size.control.alias': 32 })
})

test('routes exported path namespaces to Foundations and shows only the remaining name in review', async () => {
  const { reviewed } = await read([json('foundations.json', {
    'colour/text/primary': colour('#123456'),
    'radius/control/small': 4,
    'spacing/layout/large': 24,
    'sizes/control/medium': dimension(40),
    'breakpoint/tablet': '680px',
    'typography/body/large': { $value: { fontSize: 18 } },
    'shadow/card/floating': '0 2px 6px #0003',
    'icon/navigation/back': '<svg />',
  })])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(review.unsupported, [])
  const areas = Object.fromEntries(getReviewAreas(review.foundations, false).map(area => [area.id, area.items.map(item => item.label)]))
  assert.match(areas.colours[0], /^text\/primary · /)
  assert.match(areas.radii[0], /^control\/small · /)
  assert.match(areas.spacing[0], /^layout\/large · /)
  assert.match(areas.sizes[0], /^control\/medium · /)
  assert.match(areas.breakpoints[0], /^tablet · /)
  assert.match(areas.typography[0], /^body\/large · /)
  assert.match(areas.elevation[0], /^card\/floating · /)
  assert.match(areas.icons[0], /^navigation\/back · /)
})

test('regroups older semantic imports and exports one colour namespace without changing their references', async () => {
  const token = 'colour.color.text.primary'
  const colours = { [token]: '#123456', 'colour.color.blue.500': '#123456', 'colour.navy.900': '#112233' }
  const bindings = { [token]: { light: 'colour.color.blue.500', dark: 'colour.navy.900' } }
  const data = semanticColourGroups(new Map([[token, colours[token]]]), colours, bindings, {}, emptyWorkspaceProject)
  assert.deepEqual(data.groups.map(group => [group.prefix, group.tokens]), [['text', [token]]])
  assert.equal(data.light[token], '#123456')
  const source = colourReactSource(colours, bindings)
  assert.match(source, /"colour\/text\/primary": "#123456"/)
  assert.match(source, /"colour\/text\/primary": "#112233"/)
  assert.match(source, /"colour\/blue\/500": "#123456"/)
  const { reviewed } = await read([json('theme.json', { 'colour/text/primary': colour('#112233') })], colours)
  const review = reconcileJsonTokenFiles(reviewed, colours)
  assert.deepEqual(review.foundations.colours, { [token]: '#112233' })
})

test('groups imported and existing Foundations tokens by the segment after their namespace', async () => {
  const { reviewed } = await read([json('foundations.json', {
    'radius/control/small': 4, 'radius/card/large': 16, 'radii/control/large': 12,
    'radius/round': 99, 'spacing/layout/large': 24, 'icon/navigation/back': '<svg />',
  })])
  const { foundations } = reconcileJsonTokenFiles(reviewed)
  assert.deepEqual(groupFoundationTokens('radii', [...Object.keys(foundations.radii), 'radius/Control/medium', 'radius.radii.control.base']), [
    { id: 'control', label: 'Control', tokens: ['radius.control.large', 'radius.control.small', 'radius/Control/medium', 'radius.radii.control.base'] },
    { id: 'card', label: 'Card', tokens: ['radius.card.large'] },
    { id: '', label: 'Other', tokens: ['radius.round'] },
  ])
  assert.deepEqual(groupFoundationTokens('spacing', Object.keys(foundations.spacing)), [
    { id: 'layout', label: 'Layout', tokens: ['spacing.layout.large'] },
  ])
  assert.deepEqual(groupFoundationTokens('icons', Object.keys(foundations.icons)), [
    { id: 'navigation', label: 'Navigation', tokens: ['icons.navigation.back'] },
  ])
})

test('uses Figma aliases to bind both modes to the exact selected primitives, including shade zero', async () => {
  function figmaColour(hex, alpha, targetVariableName) {
    return { ...colour({ hex, colorSpace: 'srgb', alpha }),
      $extensions: { 'com.figma.aliasData': { targetVariableName, targetVariableSetName: 'Primitives' } } }
  }
  const { reviewed, errors } = await read([
    json('Light.tokens.json', { bg: { surface: figmaColour('#FFFFFF', 1, 'sand/0'),
      scrim: figmaColour('#14213A', .5, 'navy/900'), missing: figmaColour('#FFFFFF', 1, 'paper/50') } }),
    json('Dark.tokens.json', { bg: { surface: figmaColour('#14213A', 1, 'navy/900') } }),
    json('Value.tokens.json', { color: { sand: { 0: colour('#FFFFFF') }, duplicate: { 50: colour('#FFFFFF') }, navy: { 900: colour('#14213A') } } }),
  ])
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  const selected = new Set(Object.keys(review.foundations.colours))
  const final = review.foundations.colours
  const { bindings, unmapped } = reviewImportedColourMappings(review, selected, {}, {}, final)
  assert.deepEqual(bindings['colour.bg.surface'], { light: 'colour.sand.0', dark: 'colour.navy.900' })
  assert.equal(final['colour.bg.scrim'], '#14213A80')
  assert.deepEqual(unmapped, [
    { token: 'colour.bg.scrim', mode: 'light', reason: 'colour.navy.900 does not match the exported colour (#14213A80).' },
    { token: 'colour.bg.missing', mode: 'light', reason: 'No unique primitive matches colour.paper.50.' },
  ])
  const withoutShade = { ...final }
  delete withoutShade['colour.sand.0']
  assert.deepEqual(mergeImportedColourBindings(review, selected, {}, {}, withoutShade)['colour.bg.surface'], { dark: 'colour.navy.900' })
  assert.deepEqual(mergeImportedColourBindings(review, selected, {}, final, final)['colour.bg.surface'], bindings['colour.bg.surface'])
})

test('shows imports in an open colour draft while preserving unrelated edits', () => {
  const before = { name: 'Test', madeBy: 'Polaris', project: { ...emptyWorkspaceProject,
    foundations: { ...emptyWorkspaceProject.foundations, colours: { 'colour.brand.500': '#112233' } } } }
  const after = { ...before, project: { ...before.project, foundations: { ...before.project.foundations,
    colours: { ...before.project.foundations.colours, 'colour.text.primary': '#112233' } } },
    semanticColourBindings: { 'colour.text.primary': { light: 'colour.brand.500', dark: 'colour.brand.500' } } }
  const draft = { colours: { 'colour.brand.500': '#334455' }, bindings: {}, locks: [], groups: {}, names: {}, methods: {} }
  const rebased = rebaseColourDraftAfterImport(before, after, draft)
  assert.deepEqual(rebased.bindings, after.semanticColourBindings)
  assert.equal(rebased.colours['colour.brand.500'], '#334455')
  assert.equal(resolveSemanticColours(rebased.colours, rebased.bindings)['colour.text.primary'], '#334455')
})

test('keeps locked shades through imports, including when an import adds a missing base', async () => {
  const project = { ...emptyWorkspaceProject, foundations: { ...emptyWorkspaceProject.foundations, colours: {
    'colour.brand.500': '#222222', 'colour.brand.600': '#111111', 'colour.brand.700': '#000000',
    'colour.partial.600': '#444444',
  } } }
  const locks = ['colour.brand.600']
  const { reviewed } = await read([
    json('theme-light.json', { brand: { 600: colour('#eeeeee'), 700: colour('#333333') },
      partial: { 500: colour('#555555'), 600: colour('#dddddd') } }),
    json('theme-dark.json', { brand: { 600: colour('#cccccc') } }),
  ])
  const review = reconcileJsonTokenFiles(reviewed, project.foundations.colours, locks)
  assert.deepEqual(review.lockedShades, ['colour.brand.600', 'colour.partial.600'])
  assert.equal(review.colourModes['colour.brand.600'], undefined)
  const areas = getReviewAreas(review.foundations, false, review.colourModes)
  const selected = new Set(areas.flatMap(area => area.items.map(item => item.id)))
  const imported = getImportJobs(areas, selected, false).reduce((draft, job) => job.run(draft), project)
  assert.deepEqual(imported.foundations.colours, {
    ...project.foundations.colours, 'colour.brand.700': '#333333', 'colour.partial.500': '#555555',
  })
  const persistedLocks = lockedShadeTokens(project.foundations.colours, locks)
  assert.deepEqual(lockedShadeTokens(imported.foundations.colours, persistedLocks),
    ['colour.brand.600', 'colour.partial.600'])
})

test('routes every supported foundation category through review and saves optional groups in older workspaces', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 1L4 4"/></svg>'
  const { reviewed, errors } = await read([json('foundations.json', {
    palette: { base: colour('#123456'), alias: { $value: '{palette.base}' } },
    typography: { body: { $type: 'typography', $value: {
      fontFamily: ['Inter', 'sans-serif'], fontSize: '{typography.fontSize.body}', fontWeight: 'semibold',
      lineHeight: 1.5, letterSpacing: { value: -0.25, unit: 'px' },
    } }, fontSize: { body: dimension(16) }, emphasis: { type: 'fontWeights', value: 'bold' } },
    spacing: { small: { type: 'FLOAT', value: 4 } },
    sizes: { control: dimension(40) },
    radius: { card: dimension(8) },
    breakpoint: { compact: { type: 'number', value: '480px' } },
    shared: { $type: 'shadow', $value: [{
      offsetX: { value: 0, unit: 'px' }, offsetY: { value: 4, unit: 'px' },
      blur: { value: 8, unit: 'px' }, spread: { value: 0, unit: 'px' }, color: '#0003',
    }] },
    icons: { arrow: { type: 'STRING', value: svg } },
    flag: { $type: 'boolean', $value: true },
    cycle: colour('{cycle}'),
  })])
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.equal(review.skipped, 2)
  assert.ok(review.unsupported.some(({ token, reason }) => token.endsWith('cycle') && /Cannot resolve/.test(reason)))
  const areas = getReviewAreas(review.foundations, false)
  const selected = new Set(areas.flatMap(area => area.items.map(item => item.id)))
  const draft = getImportJobs(areas, selected, false).reduce((project, job) => job.run(project), emptyWorkspaceProject)
  assert.equal(draft.foundations.colours['colour.palette.alias'], '#123456')
  assert.deepEqual(draft.foundations.typography['typography.body'], {
    fontFamily: 'Inter, sans-serif', fontSize: 16, fontWeight: 600, lineHeight: 1.5, letterSpacing: -0.25,
  })
  assert.deepEqual(draft.foundations.typography['typography.fontSize.body'], { fontSize: 16 })
  assert.deepEqual(draft.foundations.typography['typography.emphasis'], { fontWeight: 700 })
  assert.deepEqual(draft.foundations.spacing, { 'spacing.small': 4 })
  assert.deepEqual(draft.foundations.sizes, { 'size.control': 40 })
  assert.deepEqual(draft.foundations.radii, { 'radius.card': 8 })
  assert.deepEqual(draft.foundations.breakpoints, { 'breakpoint.compact': 480 })
  assert.deepEqual(draft.foundations.elevation, { shared: '0px 4px 8px 0px #0003' })
  assert.deepEqual(draft.foundations.icons, { 'icons.arrow': svg })
  assert.deepEqual(scanWorkspace(draft).findings, [])
})

test('keeps same-named tokens in separate categories and marks unsupported-only JSON for review', async () => {
  const { reviewed, errors } = await read([
    json('type.json', { shared: { $type: 'fontFamily', $value: 'Inter' } }),
    json('icons.json', { shared: { $type: 'svg', $value: '<svg />' } }),
    json('unknown.json', { motion: { $type: 'duration', $value: { value: 200, unit: 'ms' } } }),
  ])
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.equal(review.skipped, 1)
  const areas = getReviewAreas(review.foundations, false)
  const selected = new Set(['typography:shared'])
  const draft = getImportJobs(areas, selected, false).reduce((project, job) => job.run(project), emptyWorkspaceProject)
  assert.deepEqual(draft.foundations.typography, { shared: { fontFamily: 'Inter' } })
  assert.equal(draft.foundations.icons, undefined)
})

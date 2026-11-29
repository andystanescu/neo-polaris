import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveSemanticColours } from '../src/domain/colours.ts'
import { emptyWorkspaceProject, mergeImportedColourBindings, readJsonTokenFiles, reconcileJsonTokenFiles } from '../src/domain/workspace-import.ts'
import { getImportJobs, getReviewAreas } from '../src/app/onboarding-import.ts'
import { scanWorkspace } from '../src/domain/health.ts'

const colour = value => ({ $type: 'color', $value: value })
const dimension = value => ({ $type: 'dimension', $value: { value, unit: 'px' } })
const json = (name, tokens) => new File([JSON.stringify(tokens)], name)
const read = files => readJsonTokenFiles(files, new AbortController().signal)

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
  assert.deepEqual(draft.foundations.sizes, { 'size.sizes.control': 40 })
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

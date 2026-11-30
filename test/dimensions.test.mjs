import assert from 'node:assert/strict'
import test from 'node:test'
import { dimensionDownload, dimensionGroups, dimensionOrderIssue, dimensionTokenValue, dimensionUsage,
  openDimensions, rawDimensions, recoverDimensionsDraft, resolveDimensions } from '../src/domain/dimensions.ts'
import { phaseOneProject } from '../src/fixtures/phase-one.ts'
import { readDimensionsDraft, readWorkspace, saveWorkspace, writeDimensionsDraft } from '../src/app/preview-session.ts'

const foundations = {
  ...phaseOneProject.foundations,
  spacing: { 'spacing.stack.medium': 8, 'spacing.odd': 6 },
  sizes: { 'size.controls.medium': 8, 'size.controls.large': 44 },
  radii: { 'radius.control.medium': 8, 'radius.full': 999 },
}

test('maps all dimensions to one scale without changing existing token IDs or values', () => {
  const settings = openDimensions(foundations)
  assert.equal(settings.mappings.spacing['spacing.stack.medium'], settings.mappings.sizes['size.controls.medium'])
  assert.equal(settings.mappings.radii['radius.control.medium'], settings.mappings.sizes['size.controls.medium'])
  assert.deepEqual(resolveDimensions(settings), {
    spacing: foundations.spacing, sizes: foundations.sizes, radii: foundations.radii,
  })
  assert.equal(dimensionOrderIssue(settings), 0)
  const adjusted = { ...settings, base: 5 }
  assert.equal(dimensionTokenValue(adjusted, 'radii', 'radius.control.medium'), 10)
  assert.equal(dimensionTokenValue(adjusted, 'spacing', 'spacing.stack.medium'), 10)
  assert.equal(dimensionTokenValue(adjusted, 'sizes', 'size.controls.medium'), 10)
  assert.equal(dimensionTokenValue(adjusted, 'radii', 'radius.full'), 999)
  assert.notEqual(dimensionOrderIssue(adjusted), 0)
  assert.match(dimensionDownload(settings), /"size\/controls\/large": scale\["scale\/44px"\]/)
  assert.deepEqual(dimensionGroups(settings, 'radii').map(group => group.name), ['Control', 'Other'])
})

test('recovers a Dimensions draft with newly imported tokens and keeps it out of version history', t => {
  const storage = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const workspace = { name: 'Test', madeBy: 'Design', project: { ...phaseOneProject, foundations } }
  const saved = openDimensions(foundations)
  const draft = { settings: { ...saved, base: 5 }, baseline: resolveDimensions(saved) }
  assert.equal(saveWorkspace(workspace), true)
  assert.equal(writeDimensionsDraft(workspace, draft), true)
  const imported = { ...workspace, project: { ...workspace.project, foundations: { ...foundations,
    spacing: { ...foundations.spacing, 'spacing.stack.huge': 80 },
  } } }
  assert.equal(saveWorkspace(imported), true)
  const stored = readWorkspace()
  assert.equal(stored.dimensionsHistory, undefined)
  assert.equal(stored.dimensionsDraft, undefined)
  const recovered = recoverDimensionsDraft(readDimensionsDraft(stored), stored.project.foundations)
  assert.equal(dimensionTokenValue(recovered, 'spacing', 'spacing.stack.huge'), 80)
  assert.equal(dimensionTokenValue(recovered, 'spacing', 'spacing.stack.medium'), 10)
})

test('shows real uses from component properties and composition gaps', () => {
  assert.deepEqual(dimensionUsage(phaseOneProject, 'radii', 'radius.action'), ['Button'])
  assert.deepEqual(dimensionUsage(phaseOneProject, 'spacing', 'spacing.region'), ['Call to action', 'Landing section'])
  const version = phaseOneProject.versions['version-button-initial']
  const project = { ...phaseOneProject, versions: { ...phaseOneProject.versions, [version.id]: {
    ...version, properties: { ...version.properties, padding: { kind: 'text', value: '6px' } },
  } } }
  assert.deepEqual(rawDimensions(project, 'spacing'), [{ value: 6, users: ['Button'] }])
})

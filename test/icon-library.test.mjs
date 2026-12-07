import assert from 'node:assert/strict'
import { test } from 'node:test'
import { phaseOneProject, phaseOneEntries } from '../src/fixtures/phase-one.ts'
import { defaultIconDetails, defaultIconRules, iconConsumers, iconDrawingRules, iconNameStatus, iconPlacements, iconUsageByEntity, normaliseIconName } from '../src/domain/icon-library.ts'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'

const key = phaseOneEntries.component.versionId
const component = phaseOneProject.versions[key]
const icon = 'cloud-upload'
const componentWithIcon = { ...component, properties: { ...component.properties,
  icon: { kind: 'text', value: icon }, showIcon: { kind: 'text', value: 'true' } } }
const project = { ...phaseOneProject, versions: { ...phaseOneProject.versions, [key]: componentWithIcon } }
const settings = { rules: defaultIconRules, details: { [icon]: { ...defaultIconDetails(icon), sizeOverrides: { 18: 16 } } } }

test('a filled icon uses its own drawing style while other icons follow the library default', () => {
  const filled = { ...defaultIconDetails('filled-mark'), drawingStyle: 'filled' }
  assert.deepEqual(iconDrawingRules(defaultIconRules, filled), { ...defaultIconRules, fill: 'filled' })
  assert.equal(iconDrawingRules(defaultIconRules, defaultIconDetails(icon)).fill, 'outline')
  assert.equal(iconDrawingRules(defaultIconRules, { ...filled, drawingStyle: undefined }).fill, 'outline')
  assert.equal(defaultIconRules.fill, 'outline')
})

test('a line thickness override combines with drawing style and can return to the latest default', () => {
  const custom = { ...defaultIconDetails(icon), drawingStyle: 'filled', strokeOverride: 2.5 }
  const libraryRules = { ...defaultIconRules, stroke: 2 }
  assert.deepEqual(iconDrawingRules(libraryRules, custom), { ...libraryRules, fill: 'filled', stroke: 2.5 })
  assert.equal(iconDrawingRules(libraryRules, defaultIconDetails('another-icon')).stroke, 2)
  assert.equal(iconDrawingRules(libraryRules, { ...custom, strokeOverride: undefined }).stroke, 2)
})

test('line ends and joins can be overridden and reset independently for one icon', () => {
  const libraryRules = { ...defaultIconRules, cap: 'butt', join: 'miter' }
  const custom = { ...defaultIconDetails(icon), strokeOverride: 2.5, capOverride: 'square', joinOverride: 'bevel' }
  assert.deepEqual(iconDrawingRules(libraryRules, custom), { ...libraryRules, stroke: 2.5, cap: 'square', join: 'bevel' })
  assert.deepEqual(iconDrawingRules(libraryRules, { ...custom, capOverride: undefined }),
    { ...libraryRules, stroke: 2.5, join: 'bevel' })
  assert.deepEqual(iconDrawingRules(libraryRules, { ...custom, joinOverride: undefined }),
    { ...libraryRules, stroke: 2.5, cap: 'square' })
  assert.equal(iconDrawingRules(libraryRules, defaultIconDetails('another-icon')), libraryRules)
})

test('canvas and safe-area overrides inherit independently and fit the effective canvas', () => {
  const rules = { ...defaultIconRules, canvas: 32, margin: 6 }
  const custom = { ...defaultIconDetails(icon), canvasOverride: 12, marginOverride: 4 }
  assert.deepEqual(iconDrawingRules(rules, custom), { ...rules, canvas: 12, margin: 4 })
  assert.deepEqual(iconDrawingRules(rules, { ...custom, canvasOverride: undefined }), { ...rules, margin: 4 })
  assert.deepEqual(iconDrawingRules(rules, { ...custom, marginOverride: undefined }), { ...rules, canvas: 12, margin: 5 })
  assert.equal(iconDrawingRules(rules, defaultIconDetails('another-icon')), rules)
})

test('a smaller-size stroke policy affects only its icon and applies after size overrides', () => {
  const custom = { ...settings.details[icon], smallerOverride: 'scale' }
  assert.equal(iconDrawingRules(defaultIconRules, custom).smaller, 'scale')
  assert.equal(iconDrawingRules(defaultIconRules, defaultIconDetails('another-icon')).smaller, 'keep')
  assert.ok(iconPlacements(project, { [icon]: custom }).get(icon).every(use => use.scaled && use.size === 16))
  assert.ok(iconPlacements(project, settings.details).get(icon).every(use => !use.scaled))
  assert.equal(iconDrawingRules({ ...defaultIconRules, smaller: 'scale' }, { ...custom, smallerOverride: 'keep' }).smaller, 'keep')
})

test('counts icon uses through pinned patterns and layouts and applies the selected size overrides', () => {
  assert.equal(normaliseIconName('CloudUpload.svg'), icon)
  const uses = iconPlacements(project, settings.details).get(icon)
  assert.deepEqual(uses.map(use => use.kind).sort(), ['component', 'layout', 'pattern'])
  assert.ok(uses.every(use => use.size === 16))
  assert.deepEqual(new Set(iconConsumers(project, icon)), new Set(Object.keys(project.entities)))
})

test('counts each component, pattern and layout once across sizes, states and repeated instances', () => {
  const placements = iconPlacements(project, settings.details).get(icon)
  const repeated = placements.map(use => ({ ...use, id: use.id + '/hover', state: 'hover', size: 24 }))
  const usage = iconUsageByEntity([...placements, ...repeated])
  assert.equal(usage.size, 3)
  assert.deepEqual([...usage.values()].map(group => group.map(use => use.size)), [[16, 24], [16, 24], [16, 24]])
})

test('decorative icons need no name in the library or in an icon-only placement', () => {
  const { content: _content, ...structure } = componentWithIcon.structure
  const iconOnlyProject = { ...project, versions: { ...project.versions, [key]: { ...componentWithIcon, structure } } }
  const decorative = { ...defaultIconDetails(icon), label: '' }
  const meaningful = { ...decorative, decorative: false }
  const placement = (details) => iconPlacements(iconOnlyProject, details).get(icon)[0].nameStatus
  assert.equal(iconNameStatus(decorative), 'decorative')
  assert.equal(placement({ [icon]: decorative }), 'decorative')
  assert.equal(placement({}), 'decorative')
  assert.equal(iconNameStatus(meaningful), 'missing')
  assert.equal(placement({ [icon]: meaningful }), 'missing')
  assert.equal(iconNameStatus(meaningful, 'Upload'), 'named')
  assert.equal(placement({ [icon]: { ...meaningful, label: 'Upload' } }), 'named')
})

test('exposes icon presentation settings to other sections only after publishing', () => {
  const record = { savedAt: '2026-12-01', values: { [icon]: '<svg />' }, iconSettings: settings }
  const workspace = { name: 'Test', madeBy: 'Test', project, simpleFoundationHistory: { icons: [record] } }
  assert.equal(publishedFoundationState(workspace).project.iconDetails, undefined)
  const release = publishedFoundationState({ ...workspace, simpleFoundationHistory: { icons: [{ ...record, publishedAt: '2026-12-02' }] } })
  assert.equal(release.project.iconDetails[icon].sizeOverrides[18], 16)
  assert.equal(release.project.foundations.icons[icon], '<svg />')
})

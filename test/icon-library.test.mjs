import assert from 'node:assert/strict'
import { test } from 'node:test'
import { phaseOneProject, phaseOneEntries } from '../src/fixtures/phase-one.ts'
import { defaultIconDetails, defaultIconRules, iconConsumers, iconNameStatus, iconPlacements, normaliseIconName } from '../src/domain/icon-library.ts'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'

const key = phaseOneEntries.component.versionId
const component = phaseOneProject.versions[key]
const icon = 'cloud-upload'
const componentWithIcon = { ...component, properties: { ...component.properties,
  icon: { kind: 'text', value: icon }, showIcon: { kind: 'text', value: 'true' } } }
const project = { ...phaseOneProject, versions: { ...phaseOneProject.versions, [key]: componentWithIcon } }
const settings = { rules: defaultIconRules, details: { [icon]: { ...defaultIconDetails(icon), sizeOverrides: { 18: 16 } } } }

test('counts icon uses through pinned patterns and layouts and applies the selected size overrides', () => {
  assert.equal(normaliseIconName('CloudUpload.svg'), icon)
  const uses = iconPlacements(project, settings.details).get(icon)
  assert.deepEqual(uses.map(use => use.kind).sort(), ['component', 'layout', 'pattern'])
  assert.ok(uses.every(use => use.size === 16))
  assert.deepEqual(new Set(iconConsumers(project, icon)), new Set(Object.keys(project.entities)))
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

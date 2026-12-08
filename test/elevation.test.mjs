import assert from 'node:assert/strict'
import { test } from 'node:test'
import { elevationChecks, elevationColours, elevationDarkStyles, elevationReactDownload, elevationUsers, elevationValues,
  openElevation, orderedElevationEntries, shadowCss, starterElevation } from '../src/domain/elevation.ts'
import { resolveComposition } from '../src/domain/composition.ts'

const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }

test('opening Elevation preserves imported shadows and separates effects from the scale', () => {
  const original = '0 4px 8px #0003, inset 1px 2px 3px rgb(5, 10, 15)'
  const saved = openElevation({ ...foundations, elevation: { 'shadow.custom': original } }).saved
  const imported = saved.find(entry => entry.id === 'shadow.custom')
  assert.equal(imported.level, undefined)
  assert.equal(imported.layers[0].opacity, 20)
  assert.equal(imported.layers[1].inset, true)
  assert.equal(shadowCss(imported, {}, 'light'), original)
  assert.equal(saved.filter(entry => entry.level !== undefined).length, 5)
})

test('saving preserves consumer values and published styles affect both light and dark composition', () => {
  const entry = starterElevation.find(entry => entry.level === 3)
  const version = { savedAt: '2026-11-30', baseline: [], entries: [entry] }
  assert.deepEqual(elevationDarkStyles(foundations, {}, version), {})
  const values = elevationValues([entry], foundations)
  const published = { ...version, publishedAt: '2026-12-01', values }
  const live = { ...foundations, elevation: values }
  assert.deepEqual(openElevation(live, [published], published).saved, [entry])
  const dark = elevationDarkStyles(live, {}, published)
  assert.match(dark[entry.id].boxShadow, /32%/)
  assert.equal(dark[entry.id].backgroundColor, '#1f2c45')
  assert.deepEqual(elevationDarkStyles({ ...live, elevation: { [entry.id]: 'none' } }, {}, published), {})

  const component = { id: 'button-v1', entityId: 'button', kind: 'component',
    properties: { Shadow: { kind: 'elevation', token: entry.id } },
    structure: { element: 'button', styles: { boxShadow: 'Shadow' } } }
  const pattern = { id: 'nav-v1', entityId: 'nav', kind: 'pattern', properties: {},
    regions: [{ items: [{ versionId: component.id }] }] }
  const project = { foundations: live, versions: { [component.id]: component, [pattern.id]: pattern },
    entities: { button: { id: 'button', kind: 'component', name: 'Button' }, nav: { id: 'nav', kind: 'pattern', name: 'Navigation' } } }
  assert.deepEqual(elevationUsers(project, entry.id).map(user => user.name), ['Button', 'Navigation'])
  const owner = { versionId: component.id, entityId: 'button', kind: 'component' }
  assert.deepEqual(resolveComposition(project, owner).element.styles, { boxShadow: values[entry.id] })
  assert.deepEqual(resolveComposition(project, owner, dark).element.styles, dark[entry.id])
})

test('checks detect invalid scale edits and exports omit hidden layers', () => {
  const entry = starterElevation.find(entry => entry.level === 3)
  const changed = { ...entry, layers: [{ ...entry.layers[0], y: 2 }, { ...entry.layers[1], hidden: true }] }
  const entries = starterElevation.map(item => item === entry ? changed : item)
  assert.ok(elevationChecks(changed, entries, elevationColours(foundations)).some(check =>
    check.label === 'Stronger than level 2' && check.result === 'fail'))
  const { source } = elevationReactDownload([changed], foundations, {})
  assert.match(source, /"elevation\/3"/)
  assert.match(source, /0px 2px 32px 0px/)
  assert.doesNotMatch(source, /0px 4px 8px 0px/)
})

test('a saved removal and working edits survive importing an unrelated shadow', () => {
  const values = { 'shadow.old': '0 2px 8px #0003' }
  const start = openElevation({ ...foundations, elevation: values })
  const entries = start.saved.filter(entry => entry.id !== 'shadow.old')
  const version = { savedAt: '2026-11-30', baseline: start.live, entries }
  const edited = entries.map(entry => entry.level === 3 ? { ...entry, name: 'Floats' } : entry)
  const reopened = openElevation({ ...foundations, elevation: { ...values, 'shadow.new': '1px 1px #000' } }, [version],
    undefined, { baseline: entries, entries: edited })
  assert.ok(!reopened.draft.some(entry => entry.id === 'shadow.old'))
  assert.ok(reopened.draft.some(entry => entry.id === 'shadow.new'))
  assert.equal(reopened.draft.find(entry => entry.level === 3).name, 'Floats')
})

test('inserts intermediate elevation levels and orders effects independently', () => {
  const small = starterElevation.find(entry => entry.level === 1)
  const large = starterElevation.find(entry => entry.level === 2)
  const middle = { ...large, id: 'elevation.between', level: 1.5 }
  const broad = { ...large, id: 'elevation.broad', level: undefined }
  const subtle = { ...small, id: 'elevation.subtle', level: undefined }
  assert.deepEqual(orderedElevationEntries([broad, large, small, subtle, middle]).map(entry => entry.id),
    [small.id, middle.id, large.id, subtle.id, broad.id])
  const { source } = elevationReactDownload([large, middle, small], foundations, {})
  assert.ok(source.indexOf('"elevation/1"') < source.indexOf('"elevation/between"'))
  assert.ok(source.indexOf('"elevation/between"') < source.indexOf('"elevation/2"'))
})

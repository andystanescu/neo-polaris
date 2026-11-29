import assert from 'node:assert/strict'
import test from 'node:test'
import { splitColours } from '../src/domain/colours.ts'
import { semanticColourGroups } from '../src/domain/semantic-colour-groups.ts'
import { phaseOneEntries, phaseOneProject } from '../src/fixtures/phase-one.ts'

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
    'colour.bg.surface': '#FFFFFF', 'colour.text.primary': '#000000', 'colour.text.disabled': '#EEEEEE',
    'colour.action.text': '#FFFFFF', 'colour.action.fill': '#14213A', 'colour.icon.notice': '#14213A',
  }
  const bindings = {
    'colour.text.primary': { darkDirect: '#EEEEEE' },
    'colour.icon.notice': { light: 'colour.navy.900' },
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
    'colour.bg/brand': '#000000', 'colour.bg.surface': '#FFFFFF', 'colour.bg.subtle': '#FFFFFF',
    'colour.text.on-brand': '#FFFFFF', 'colour.text.disabled': '#EEEEEE', 'colour.navy.900': '#000000',
  }
  const bindings = { 'colour.text.on-brand': { dark: 'colour.navy.900' } }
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
  assert.deepEqual([...review.components], [button.entityId])
  assert.equal(dark['colour.text.on-brand'], '#000000')
  assert.equal(reviews.get('colour.text.disabled').exempt, true)
})

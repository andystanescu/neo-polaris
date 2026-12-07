import assert from 'node:assert/strict'
import test from 'node:test'
import { stripTypeScriptTypes } from 'node:module'
import { readColourDraft, readTypographyDraft, readWorkspace, saveWorkspace, writeColourDraft, writeTypographyDraft } from '../src/app/preview-session.ts'
import { emptyWorkspaceProject } from '../src/domain/workspace-import.ts'
import { flattenTypography, missingTypographyRoles, openTypography, reconcileTypographyWeights, replaceTypographyFamily, typeCategory, typeFamily, typeStyleIds, typeStyleOptionLabel, typographyLineRatio, typographyReactSource } from '../src/domain/typography.ts'

test('groups imported typography, retains different families within a category, and preserves metric units', () => {
  const tokens = {
    'typography.h1': { fontFamily: 'Manrope, sans-serif', fontSize: 32, lineHeight: 40, lineHeightUnit: 'px' },
    'typography.body.regular': { fontFamily: 'Inter', fontSize: 16, lineHeight: 1.5 },
    'typography.body.editorial': { fontFamily: 'Source Serif 4', fontSize: 16, letterSpacing: 0.2 },
  }
  const design = openTypography(tokens)
  assert.equal(typeCategory(design, 'typography.h1').id, 'heading')
  assert.equal(design.settings.roles.Secondary, 'Inter')
  assert.equal(typeFamily(design, 'typography.body.editorial').name, 'Source Serif 4')
  assert.deepEqual(missingTypographyRoles(design), [])
  assert.equal(typographyLineRatio(tokens['typography.h1']), 1.25)
  assert.equal(typographyLineRatio(tokens['typography.body.regular']), 1.5)
  const saved = flattenTypography(design)
  assert.equal(saved['typography.body.editorial'].letterSpacing, 0.2)
  assert.equal(typeFamily(openTypography(saved, design.settings), 'typography.body.editorial').name, 'Source Serif 4')
})

test('reassigns style overrides and flags the nearest weight when a family changes', () => {
  const design = openTypography({
    'body.regular': { fontFamily: 'Inter', fontWeight: 400, fontSize: 16 },
    'body.emphasis': { fontFamily: 'Studio', fontWeight: 650, fontSize: 16, letterSpacing: 0.45 },
  })
  const replacement = { name: 'News', kind: 'Serif', weights: [400, 600, 800] }
  const changed = replaceTypographyFamily(design, 'Studio', replacement)
  assert.equal(changed.settings.styleSettings['body.emphasis'].family, 'News')
  assert.equal(changed.settings.styleSettings['body.emphasis'].previousWeight, 650)
  assert.deepEqual(changed.styles['body.emphasis'], { ...design.styles['body.emphasis'], fontWeight: 600 })
  assert.equal(typeFamily(changed, 'body.regular').name, 'Inter')
  const roleChange = { ...changed, settings: { ...changed.settings, roles: { ...changed.settings.roles, Secondary: 'News' } } }
  assert.equal(typeFamily(reconcileTypographyWeights(changed, roleChange), 'body.regular').name, 'News')
})

test('exports typography as React styles with resolved fonts, units and separate paragraph gaps', async () => {
  const design = openTypography({
    'typography.body.large': { fontFamily: 'Inter, sans-serif', fontSize: 16, fontWeight: 600, fontStyle: 'italic', lineHeight: 1.5, letterSpacing: -2 },
    'heading.h1': { fontFamily: 'Manrope, serif', fontSize: 32, lineHeight: 40, lineHeightUnit: 'px', letterSpacing: 0.5 },
  })
  Object.assign(design.settings.styleSettings['typography.body.large'], { trackingUnit: '%', paragraphGap: 12 })
  Object.assign(design.settings.styleSettings['heading.h1'], { paragraphGap: 0 })

  const source = typographyReactSource(design)
  assert.match(source, /satisfies Record<string, CSSProperties>/)
  const url = 'data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64')
  const { typographyStyles, typographyParagraphGaps } = await import(url)
  assert.deepEqual(typographyStyles, {
    'typography/body/large': { fontFamily: '"Inter", sans-serif', fontSize: 16, fontWeight: 600, fontStyle: 'italic', lineHeight: 1.5, letterSpacing: '-0.02em' },
    'typography/heading/h1': { fontFamily: '"Manrope", serif', fontSize: 32, lineHeight: '40px', letterSpacing: 0.5 },
  })
  assert.deepEqual(typographyParagraphGaps, { 'typography/body/large': 12, 'typography/heading/h1': 0 })
})

test('uses the first typography path segment as a category and preserves saved category choices', () => {
  const text = { fontFamily: 'Inter', fontSize: 16 }
  const original = openTypography({ 'typography.body.large': text, 'typography.editorial.heading': text })
  const editorial = typeCategory(original, 'typography.editorial.heading')
  assert.equal(editorial.name, 'Editorial')
  assert.deepEqual(typeStyleIds(original, editorial), ['typography.editorial.heading'])
  original.settings.styleSettings['typography.body.large'].category = editorial.id
  original.settings.styleSettings['typography.body.large'].name = 'Long-form copy'
  const expanded = openTypography({ ...original.styles, 'typography/editorial/caption': text }, original.settings)
  assert.equal(typeStyleOptionLabel(expanded, 'typography.body.large'), 'Editorial / Long-form copy')
  assert.equal(typeStyleOptionLabel(undefined, 'typography/body/large'), 'Body / Large')
  assert.equal(expanded.settings.categories.filter(category => category.id === editorial.id).length, 1)
  assert.deepEqual(typeStyleIds(expanded, editorial), [
    'typography.body.large', 'typography.editorial.heading', 'typography/editorial/caption',
  ])
})

test('keeps Typography drafts outside saved versions and alongside Colour drafts', t => {
  const store = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const workspace = { name: 'Typography test', madeBy: 'Tester', project: emptyWorkspaceProject }
  const draft = openTypography({ 'heading.h1': { fontFamily: 'Manrope', fontSize: 32 } })
  const colourDraft = { colours: { 'colour.sand.100': '#f1e5d3' }, locks: [], methods: {}, names: {}, bindings: {}, groups: {} }
  assert.equal(saveWorkspace(workspace), true)
  assert.equal(writeColourDraft(workspace, colourDraft), true)
  assert.equal(writeTypographyDraft(workspace, draft), true)
  assert.equal(readWorkspace().typographyHistory, undefined)
  assert.deepEqual(readTypographyDraft(readWorkspace()), draft)
  assert.deepEqual(readColourDraft(readWorkspace()), colourDraft)
  const saved = { ...workspace, typographyHistory: [{ ...draft, savedAt: '2026-01-01T00:00:00Z' }] }
  assert.equal(saveWorkspace(saved), true)
  assert.equal(writeTypographyDraft(saved, undefined), true)
  assert.deepEqual(readWorkspace().typographyHistory, saved.typographyHistory)
  assert.deepEqual(readColourDraft(saved), colourDraft)
  assert.equal(readTypographyDraft(saved), undefined)
})

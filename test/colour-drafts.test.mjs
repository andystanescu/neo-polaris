import assert from 'node:assert/strict'
import test from 'node:test'
import { readColourDraft, readWorkspace, saveWorkspace, writeColourDraft } from '../src/app/preview-session.ts'
import { recordColourRevision, restoreColourRevision } from '../src/domain/colours.ts'
import { compareColourHistory, compareHistoryPair } from '../src/domain/colour-history.ts'
import { summariseColourDraftChanges } from '../src/domain/colour-draft-changes.ts'
import { publishColourVersion, publishedColourVersions, reviewColourPublication } from '../src/domain/colour-publication.ts'
import { changedDocSections, docSectionRequirement, docSectionReview, restoreDocSection } from '../src/domain/documentation.ts'
import { documentationMarkdown, markdownTable } from '../src/domain/doc-markdown.ts'
import { recentWorkspaceVersions } from '../src/domain/recent-versions.ts'
import { emptyWorkspaceProject } from '../src/domain/workspace-import.ts'

const originalColours = { 'colour.brand.500': '#123456', 'colour.text.primary': '#123456' }
const settings = {
  locks: [], methods: { brand: 'srgb' }, names: { brand: 'Brand' },
  bindings: { 'colour.text.primary': { light: 'colour.brand.500', dark: 'colour.brand.500' } },
  groups: { text: 'Text' },
}
const first = { savedAt: '2026-01-01T00:00:00Z', colours: originalColours, settings }
const workspace = {
  name: 'Polaris test', madeBy: 'Test',
  project: { ...emptyWorkspaceProject, foundations: { ...emptyWorkspaceProject.foundations, colours: originalColours } },
  colourHistory: [first],
}

test('shows the actual working draft, latest unpublished save and current release with matching History links', () => {
  const published = { ...first, publication: { at: '2026-02-01T00:00:00Z', acknowledgedFailures: 0 } }
  const olderRelease = { ...first, savedAt: '2026-01-02T00:00:00Z', publication: { at: '2026-01-03T00:00:00Z', acknowledgedFailures: 0 } }
  const saved = { ...first, savedAt: '2026-01-15T00:00:00Z', updatedAt: '2026-01-16T00:00:00Z', incomplete: true }
  const entries = recentWorkspaceVersions({ ...workspace, colourHistory: [saved, olderRelease, published] },
    { ...settings, colours: originalColours })
  assert.deepEqual(entries.map(({ label, status, at }) => [label, status, at]), [
    ['Colours', 'Unsaved', undefined], ['Colours · v1.2', 'Incomplete', saved.updatedAt], ['Colours · v1.0', 'Published', published.publication.at],
  ])
  assert.deepEqual(entries.map(entry => new URLSearchParams(entry.href.split('?')[1]).get('to')), ['workspace', saved.savedAt, published.savedAt])
  assert.equal(entries[0].summary, '1 palette · 1 semantic token')
})

test('shows the first system snapshot as saved and lists a sole published revision once', () => {
  const empty = { ...workspace, colourHistory: [] }
  assert.deepEqual(recentWorkspaceVersions(empty, undefined), [])
  const firstSystemVersion = { savedAt: first.savedAt, project: workspace.project }
  const entries = recentWorkspaceVersions({ ...empty, firstSystemVersion }, undefined)
  assert.deepEqual(entries.map(({ status, href }) => [status, href]), [['Saved', '#library/setup/firstVersion']])
  const published = { ...first, publication: { at: '2026-02-01T00:00:00Z', acknowledgedFailures: 0 } }
  assert.deepEqual(recentWorkspaceVersions({ ...workspace, colourHistory: [published] }, undefined).map(entry => entry.status), ['Published'])
})

test('lists the renamed, added, removed and lock-only palettes a discard would affect', () => {
  const saved = { ...settings, colours: { ...originalColours, 'colour.cool.600': '#445566', 'colour.warm.50': '#FDF2ED' },
    names: { brand: 'Brand', cool: 'Cool', warm: 'Warm neutrals' } }
  const { 'colour.warm.50': _removed, ...remaining } = saved.colours
  const draft = { ...saved, colours: { ...remaining, 'colour.forest.500': '#336644' }, names: { brand: 'Beacon', cool: 'Cool' },
    locks: ['colour.cool.600'], groups: { ...saved.groups, chart: 'Chart' },
    documentation: { reviewed: { overview: 'review signature' } }, excludedPairs: ['excluded-pair'] }
  assert.deepEqual(summariseColourDraftChanges(saved, draft), {
    palettes: [{ id: 'brand', name: 'Beacon' }, { id: 'cool', name: 'Cool' }, { id: 'warm', name: 'Warm neutrals' },
      { id: 'forest', name: 'Forest' }], semantic: true, docs: true, contrast: true,
  })
})

test('counts a generation-method edit without treating resolved colour values as semantic edits', () => {
  const saved = { ...settings, colours: originalColours }
  const draft = { ...saved, colours: { 'colour.brand.500': '#567890', 'colour.text.primary': '#567890' },
    bindings: { 'colour.text.primary': { dark: 'colour.brand.500', light: 'colour.brand.500' } } }
  const summary = { palettes: [{ id: 'brand', name: 'Brand' }], semantic: false, docs: false, contrast: false }
  assert.deepEqual(summariseColourDraftChanges(saved, draft), summary)
  assert.deepEqual(summariseColourDraftChanges(saved, { ...saved, methods: { brand: 'oklch' } }), summary)
  assert.equal(summariseColourDraftChanges(saved, { ...saved, bindings: { 'colour.text.primary': { light: 'colour.brand.500' } } }).semantic, true)
})

test('recovers a draft separately and saves the old draft and restored version together', t => {
  const storage = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let failWrites = false
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { return storage.get(key) ?? null },
    setItem(key, value) {
      if (failWrites) throw new Error('Storage unavailable')
      storage.set(key, value)
    },
  } })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })

  const colours = { 'colour.brand.500': '#987654', 'colour.text.primary': '#987654' }
  const draft = { ...settings, colours, locks: ['colour.brand.600'] }
  assert.equal(saveWorkspace(workspace), true)
  assert.equal(writeColourDraft(workspace, draft), true)
  assert.deepEqual(readWorkspace(), workspace)
  assert.deepEqual(readColourDraft(workspace), draft)
  assert.equal(saveWorkspace(workspace), true)
  assert.deepEqual(readColourDraft(workspace), draft)

  const restored = restoreColourRevision(first, settings)
  const next = { ...workspace, colourHistory: [{ savedAt: '2026-01-02T00:00:00Z', colours, settings }, first] }
  failWrites = true
  assert.equal(saveWorkspace(next, restored), false)
  assert.deepEqual(readWorkspace().colourHistory, [first])
  assert.deepEqual(readColourDraft(workspace), draft)

  failWrites = false
  assert.equal(saveWorkspace(next, restored), true)
  assert.deepEqual(readWorkspace().colourHistory, next.colourHistory)
  assert.deepEqual(readColourDraft(workspace), { ...settings, colours: originalColours, restored: true })
  assert.equal(saveWorkspace(next, null), true)
  assert.equal(readColourDraft(workspace), undefined)
})

test('publishes a saved snapshot with non-blocking WCAG AA warnings and preserves it across later saves', () => {
  const snapshot = { ...first, colours: { ...originalColours, 'colour.bg.surface': '#123456' }, settings: {
    ...settings, bindings: { ...settings.bindings, 'colour.bg.surface': { light: 'colour.brand.500', dark: 'colour.brand.500' } },
  } }
  const releaseDate = '2026-02-02T00:00:00Z'
  const newer = { ...first, savedAt: '2026-02-01T00:00:00Z' }
  const entries = [newer, snapshot]
  const review = reviewColourPublication(snapshot, workspace.project)
  assert.equal(review.incomplete, false)
  assert.deepEqual(review.failures.map(check => [check.foreground, check.background, check.mode, check.ratio, check.threshold]), [
    ['colour.text.primary', 'colour.bg.surface', 'light', 1, 4.5],
    ['colour.text.primary', 'colour.bg.surface', 'dark', 1, 4.5],
  ])
  assert.deepEqual(publishedColourVersions(entries), [])
  const released = publishColourVersion(entries, snapshot.savedAt, workspace.project, releaseDate)
  assert.deepEqual(released[1], { ...snapshot, publication: { at: releaseDate, acknowledgedFailures: 2 } })
  assert.equal(released[0], newer)
  assert.equal(publishColourVersion(released, snapshot.savedAt, workspace.project, releaseDate), undefined)
  const nextRelease = publishColourVersion(released, newer.savedAt, workspace.project, '2026-02-03T00:00:00Z')
  const history = recordColourRevision(nextRelease, { ...first, savedAt: '2026-02-04T00:00:00Z', incomplete: true })
  assert.deepEqual(publishedColourVersions(history).map(entry => entry.savedAt), [newer.savedAt, snapshot.savedAt])
  const outOfOrder = publishColourVersion(publishColourVersion(entries, newer.savedAt, workspace.project, releaseDate),
    snapshot.savedAt, workspace.project, '2026-02-03T00:00:00Z')
  assert.deepEqual(publishedColourVersions(outOfOrder).map(entry => entry.savedAt), [snapshot.savedAt, newer.savedAt])

  const excluded = { ...snapshot, settings: { ...snapshot.settings, excludedPairs: [JSON.stringify(['colour.text.primary', 'colour.bg.surface'])] } }
  assert.deepEqual(reviewColourPublication(excluded, workspace.project), { incomplete: false, unresolved: [], failures: [] })
})

test('publishes incomplete colour versions and reports unresolved mappings', () => {
  for (const version of [{ ...first, incomplete: true }, { savedAt: first.savedAt, colours: first.colours },
    { ...first, settings: { ...settings, bindings: { 'colour.text.primary': { light: 'colour.brand.500', dark: 'colour.brand.900' } } } }]) {
    const at = '2026-02-02T00:00:00Z'
    assert.equal(reviewColourPublication(version, workspace.project).incomplete, true)
    const [published] = publishColourVersion([version], version.savedAt, workspace.project, at)
    assert.equal(published.publication.at, at)
    assert.equal(published.colours, version.colours)
  }
})

test('restores legacy hex values and retains only compatible current mappings', () => {
  const colours = { ...originalColours, 'colour.text.secondary': '#AAAAAA' }
  const current = { ...settings, bindings: {
    ...settings.bindings, 'colour.text.secondary': { light: 'colour.brand.500', dark: 'colour.brand.500' },
  } }
  const draft = restoreColourRevision({ savedAt: first.savedAt, colours }, current)
  assert.deepEqual(draft.colours, colours)
  assert.deepEqual(draft.bindings, settings.bindings)
  assert.equal(draft.restored, true)
})

test('marks written sections for review when their generated figures change', () => {
  const starter = { accessibility: [{ id: 'intro', label: 'Intro', body: 'Check both modes.' }] }
  const initial = docSectionReview('accessibility', {}, starter, true, 'one failing pair')
  assert.equal(initial.status, 'review')
  const docs = { reviewed: { accessibility: initial.signature } }
  assert.equal(docSectionReview('accessibility', docs, starter, true, 'one failing pair').status, 'ready')
  assert.equal(docSectionReview('accessibility', docs, starter, true, 'no failures').status, 'review')
  assert.deepEqual(changedDocSections({}, docs).map(section => section.id), ['accessibility'])
  const revision = { ...first, settings: { ...settings, documentation: docs } }
  assert.deepEqual(restoreColourRevision(revision, settings).documentation, docs)
})

test('only required documentation reports missing or stale sections', () => {
  const starter = { accessibility: [{ id: 'intro', label: 'Intro', body: 'Check both modes.' }] }
  assert.equal(docSectionReview('building', {}, starter, false).status, 'optional')
  assert.equal(docSectionReview('building', { requirements: { building: 'required' } }, starter, false).status, 'missing')
  const optional = { requirements: { content: 'optional', accessibility: 'optional' } }
  assert.equal(docSectionReview('content', optional, starter, false).status, 'optional')
  assert.equal(docSectionReview('accessibility', optional, starter, true, 'changed source').status, 'optional')
  const excluded = { requirements: { accessibility: 'not-applicable' } }
  const review = docSectionReview('accessibility', excluded, starter, true, 'changed source')
  assert.equal(review.status, 'not-applicable')
  assert.equal(review.blocks[0].body, 'Check both modes.')
})

test('includes requirement-only changes in draft and history and restores the previous requirement', () => {
  const base = { ...settings, colours: originalColours }
  const draft = { ...base, documentation: { requirements: { content: 'optional' } } }
  assert.equal(summariseColourDraftChanges(base, draft).docs, true)
  assert.deepEqual(changedDocSections({}, draft.documentation).map(section => section.id), ['content'])
  const diff = compareColourHistory({ ...first, settings: base }, { ...first, settings: draft }, workspace.project, {})
  const change = diff.find(item => item.doc === 'content')
  assert.equal(change.before.detail, 'Required')
  assert.equal(change.after.detail, 'Optional')
  const restored = restoreDocSection('content', draft.documentation, {})
  assert.equal(docSectionRequirement('content', restored), 'required')
  assert.deepEqual(changedDocSections({}, restored), [])
})

test('exports generated Markdown with headings and table cells escaped', () => {
  const table = markdownTable(['Palette', 'Base'], [['Brand | UI\n[*]', '#121212']])
  const markdown = documentationMarkdown('Colours', [
    { title: 'Scale', blocks: [{ label: 'Primitive palettes', markdown: table }] },
    { title: 'Empty', blocks: [{ label: 'Empty', markdown: '' }] },
  ])
  assert.equal(markdown, '# Colours\n\n## Scale\n\n### Primitive palettes\n\n| Palette | Base |\n| --- | --- |\n| Brand \\| UI \\[\\*\\] | \\#121212 |\n')
})

test('treats edited generated blocks as reviewable content and restores them by section', () => {
  const block = { id: 'modes', label: 'Colour reference', body: 'Custom token notes.' }
  const docs = { generatedEdits: { variants: [block] } }
  assert.equal(docSectionReview('variants', {}, {}, true).status, 'auto')
  const review = docSectionReview('variants', docs, {}, false)
  assert.equal(review.status, 'review')
  assert.equal(docSectionReview('variants', { ...docs, reviewed: { variants: review.signature } }, {}, false).status, 'ready')
  const draft = { ...settings, colours: originalColours, documentation: docs }
  const comparison = compareColourHistory(first, { ...first, settings: draft }, workspace.project, {})
  assert.equal(comparison.find(item => item.doc === 'variants').after.label, 'Colour reference\nCustom token notes.')
  assert.deepEqual(changedDocSections(docs, restoreDocSection('variants', docs, {})).map(section => section.id), ['variants'])
  assert.deepEqual(restoreDocSection('variants', {}, docs).generatedEdits.variants, [block])
})

test('updates the incomplete colour version until it is complete', () => {
  const incomplete = { ...first, savedAt: '2026-01-02T00:00:00Z', incomplete: true }
  const created = recordColourRevision([first], incomplete)
  assert.equal(created.length, 2)
  const updated = recordColourRevision(created, { ...incomplete, savedAt: '2026-01-03T00:00:00Z' })
  assert.equal(updated.length, 2)
  assert.equal(updated[0].savedAt, incomplete.savedAt)
  assert.equal(updated[0].updatedAt, '2026-01-03T00:00:00Z')
  const completed = recordColourRevision(updated, { ...incomplete, savedAt: '2026-01-04T00:00:00Z', incomplete: false })
  assert.equal(completed.length, 2)
  assert.equal(completed[0].savedAt, incomplete.savedAt)
  assert.equal(completed[0].incomplete, false)
  assert.equal(recordColourRevision(completed, { ...first, savedAt: '2026-01-05T00:00:00Z' }).length, 3)
})

test('defaults to the latest saved comparison and orders a custom range from oldest to newest', () => {
  const ids = ['workspace', 'newest', 'middle', 'oldest']
  assert.deepEqual(compareHistoryPair(ids, undefined, undefined, false), { from: 'middle', to: 'newest' })
  assert.deepEqual(compareHistoryPair(ids, 'newest', 'oldest', true), { from: 'oldest', to: 'newest' })
  assert.deepEqual(compareHistoryPair(ids, undefined, 'workspace', false), { from: 'newest', to: 'workspace' })
  assert.deepEqual(compareHistoryPair(ids, undefined, 'oldest', false), { from: undefined, to: 'oldest' })
})

test('detects a dark-only shade change without reporting a change to its token mapping', () => {
  const bindings = { 'colour.text.primary': { light: 'colour.brand.500', dark: 'colour.brand.700' } }
  const before = { ...first, colours: { ...originalColours, 'colour.brand.700': '#223344' }, settings: { ...settings, bindings } }
  const after = { ...before, colours: { ...before.colours, 'colour.brand.700': '#334455' } }
  const changes = compareColourHistory(before, after, workspace.project, {})
  const token = changes.find(change => change.id === 'colour.text.primary')
  assert.equal(token.context, 'Dark')
  assert.equal(token.before.colour, '#223344')
  assert.equal(token.after.colour, '#334455')
  assert.equal(token.restorable, false)
  assert.equal(changes.find(change => change.id === 'colour.brand.700').kind, 'changed')
  assert.deepEqual(compareColourHistory(before, before, workspace.project, {}), [])
})

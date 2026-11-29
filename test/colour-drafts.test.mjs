import assert from 'node:assert/strict'
import test from 'node:test'
import { readColourDraft, readWorkspace, saveWorkspace, writeColourDraft } from '../src/app/preview-session.ts'
import { restoreColourRevision } from '../src/domain/colours.ts'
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

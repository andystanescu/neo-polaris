import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listRegionOptions, resolveComposition } from '../src/domain/composition.ts'
import { makeComponentVersion } from '../src/domain/component-editor.ts'
import { entityDeletion, listPropertyTokenOptions } from '../src/domain/project.ts'
import { configuredFilterTagDraftKey, readComponentDraft, readWorkspace, saveWorkspace, writeComponentDraft } from '../src/app/preview-session.ts'
import { figmaFilterTagId } from '../src/domain/filter-tag-design.ts'
import { phaseOneEntries, phaseOneProject } from '../src/fixtures/phase-one.ts'

test('legacy component defaults resolve without relying on the Polaris interface theme', () => {
  const project = structuredClone(phaseOneProject)
  const reference = phaseOneEntries.component
  const card = makeComponentVersion(reference.entityId, 'Independent card', 'Card')
  assert.equal(card.properties.fill.value, '#fff')
  assert.equal(card.properties.text.value, '#14213a')
  project.versions[reference.versionId] = { ...card, id: reference.versionId, properties: {
    ...card.properties,
    fill: { kind: 'text', value: 'var(--polaris-color-bg-surface, #fff)' },
    text: { kind: 'text', value: 'var(--polaris-color-text-primary, #14213a)' },
  } }
  const { element } = resolveComposition(project, reference)
  assert.equal(element.styles.backgroundColor, '#fff')
  assert.equal(element.styles.color, '#14213a')
})

test('deletes each kind and all its versions while keeping compositions available for repair', () => {
  const project = structuredClone(phaseOneProject)
  project.versions['version-button-next'] = {
    ...project.versions[phaseOneEntries.component.versionId], id: 'version-button-next', number: '2.0', publishedAt: '2026-01-01',
  }
  for (const [kind, use] of [['component', ['pattern', 'layout']], ['pattern', ['layout']], ['layout', []]]) {
    const target = phaseOneEntries[kind]
    const deleted = entityDeletion(project, target.entityId)
    assert.deepEqual(deleted.users.map(user => user.kind), use)
    assert.equal(deleted.project.entities[target.entityId], undefined)
    assert.deepEqual(Object.values(deleted.project.versions), Object.values(project.versions).filter(version => version.entityId !== target.entityId))
    assert.equal(deleted.project.foundations, project.foundations)
    assert.ok(project.entities[target.entityId])
    if (use.length) assert.throws(() => resolveComposition(deleted.project, phaseOneEntries[use.at(-1)]), /Invalid .* reference/)
  }
  assert.equal(entityDeletion(project, 'unknown'), undefined)
})

test('persists a deletion together with cleanup of only that component draft', t => {
  const storage = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
  } })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })

  const { entityId, versionId } = phaseOneEntries.component
  const filterTag = { id: figmaFilterTagId, kind: 'component', name: 'Filter Tag' }
  const workspace = { name: 'Polaris test', madeBy: 'Test', project: { ...phaseOneProject,
    entities: { ...phaseOneProject.entities, [filterTag.id]: filterTag } } }
  const draft = { name: 'Draft button', version: phaseOneProject.versions[versionId] }
  const newDraft = { ...draft, version: { ...draft.version, entityId: 'component-new' } }
  assert.equal(saveWorkspace(workspace), true)
  assert.equal(writeComponentDraft(workspace, entityId, draft), true)
  assert.equal(writeComponentDraft(workspace, 'new', newDraft), true)
  const earlierFilterDraft = { name: 'Earlier work', version: { ...draft.version, entityId: filterTag.id } }
  const configuredFilterDraft = { name: 'Configured work', version: { ...earlierFilterDraft.version,
    structure: { ...earlierFilterDraft.version.structure, presentation: 'filter-tag' } } }
  assert.equal(writeComponentDraft(workspace, filterTag.id, earlierFilterDraft), true)
  assert.equal(writeComponentDraft(workspace, configuredFilterTagDraftKey, configuredFilterDraft), true)
  assert.equal(saveWorkspace({ ...workspace, project: entityDeletion(workspace.project, entityId).project }), true)
  const saved = readWorkspace()
  assert.equal(saved.project.entities[entityId], undefined)
  assert.equal(readComponentDraft(saved, entityId), undefined)
  assert.deepEqual(readComponentDraft(saved, 'new'), newDraft)
  assert.deepEqual(readComponentDraft(saved, filterTag.id), earlierFilterDraft)
  assert.deepEqual(readComponentDraft(saved, configuredFilterTagDraftKey), configuredFilterDraft)
  assert.equal(writeComponentDraft(saved, configuredFilterTagDraftKey), true)
  assert.deepEqual(readComponentDraft(saved, filterTag.id), earlierFilterDraft)
  assert.equal(writeComponentDraft(saved, configuredFilterTagDraftKey, configuredFilterDraft), true)
  assert.equal(writeComponentDraft(saved, filterTag.id), true)
  assert.deepEqual(readComponentDraft(saved, configuredFilterTagDraftKey), configuredFilterDraft)
  assert.equal(writeComponentDraft(saved, filterTag.id, earlierFilterDraft), true)
  assert.equal(saveWorkspace({ ...saved, project: entityDeletion(saved.project, filterTag.id).project }), true)
  assert.equal(readComponentDraft(saved, filterTag.id), undefined)
  assert.equal(readComponentDraft(saved, configuredFilterTagDraftKey), undefined)
})

test('resolves the Phase 1 composition with responsive arrangements and populated regions only', () => {
  const layout = resolveComposition(phaseOneProject, phaseOneEntries.layout)
  const [content] = layout.regions
  const [pattern] = content.items
  const [button] = pattern.regions[0].items

  assert.equal(layout.kind, 'layout')
  assert.equal(content.base.flow, 'column')
  assert.deepEqual(content.responsive, [{ minWidthPx: 768, flow: 'row', alignment: 'center', gapPx: 24 }])
  assert.equal(pattern.kind, 'pattern')
  assert.deepEqual(pattern.regions.map(({ id }) => id), ['primary-action'])
  assert.equal(button.kind, 'component')
  assert.equal(button.version.id, phaseOneEntries.component.versionId)
})

test('resolves direct foundation, component and pattern dependencies in a layout', () => {
  const draft = structuredClone(phaseOneProject)
  draft.foundations.colours['colour.surface'] = '#245a72'
  draft.foundations.spacing['spacing.action'] = 20
  draft.foundations.spacing['spacing.region'] = 32
  draft.foundations.breakpoints['breakpoint.wide'] = 840
  draft.versions[phaseOneEntries.component.versionId].properties.label.value = 'Continue'
  const layoutRegion = draft.versions[phaseOneEntries.layout.versionId].regions[0]
  layoutRegion.accepts.maxItems = 2
  layoutRegion.items.push(phaseOneEntries.component)

  const layout = resolveComposition(draft, phaseOneEntries.layout)
  const [content] = layout.regions
  const [pattern, directButton] = content.items
  const [action] = pattern.regions
  const [button] = action.items

  assert.equal(layout.properties.padding, 32)
  assert.equal(pattern.version.id, phaseOneEntries.pattern.versionId)
  assert.equal(pattern.properties.surface, '#245a72')
  assert.equal(content.responsive[0].minWidthPx, 840)
  assert.equal(action.responsive[0].minWidthPx, 840)
  assert.equal(button.element.styles.padding, 20)
  assert.equal(button.element.content, 'Continue')
  assert.equal(button.version.id, phaseOneEntries.component.versionId)
  assert.equal(directButton.version.id, button.version.id)
  assert.deepEqual(directButton.element, button.element)
  assert.equal(phaseOneProject.foundations.spacing['spacing.action'], 16)
})

test('keeps the referenced component version when a newer version exists', () => {
  const project = structuredClone(phaseOneProject)
  project.versions['version-button-next'] = {
    ...project.versions[phaseOneEntries.component.versionId],
    id: 'version-button-next',
    number: '2.0',
  }

  const pattern = resolveComposition(project, phaseOneEntries.pattern)
  assert.equal(pattern.regions[0].items[0].version.id, phaseOneEntries.component.versionId)

  delete project.versions[phaseOneEntries.component.versionId]
  assert.throws(() => resolveComposition(project, phaseOneEntries.pattern), /Invalid component reference/)
})

test('rejects incompatible purposes and empty required regions', () => {
  const project = structuredClone(phaseOneProject)
  const button = project.versions[phaseOneEntries.component.versionId]
  const pattern = project.versions[phaseOneEntries.pattern.versionId]
  button.contract.purpose = 'input'
  assert.throws(() => resolveComposition(project, phaseOneEntries.pattern), /cannot contain input component/)

  pattern.regions[0].items = []
  assert.throws(() => resolveComposition(project, phaseOneEntries.pattern), /requires 1–1 items/)
})

test('reports unresolved token bindings', () => {
  const project = structuredClone(phaseOneProject)
  delete project.foundations.colours['colour.action.fill']
  assert.throws(() => resolveComposition(project, phaseOneEntries.layout), /Unknown foundation token "colour.action.fill"/)
})

test('reads eligible token options from the current foundations for each kind of entity', () => {
  const project = structuredClone(phaseOneProject)
  project.foundations.colours['colour.brand'] = '#245a72'
  project.foundations.spacing['spacing.section'] = 36

  const { component, pattern, layout } = phaseOneEntries
  const brand = { token: 'colour.brand', value: '#245a72' }
  assert.ok(listPropertyTokenOptions(project, component, 'fill').some(({ token }) => token === brand.token))
  assert.ok(listPropertyTokenOptions(project, pattern, 'surface').some(({ value }) => value === brand.value))
  assert.ok(listPropertyTokenOptions(project, layout, 'padding').some(({ token }) => token === 'spacing.section'))
  assert.ok(!listPropertyTokenOptions(project, layout, 'padding').some(({ token }) => token === brand.token))
})

test('derives eligible components and patterns from the current project and region contracts', () => {
  const project = structuredClone(phaseOneProject)
  const { component, pattern, layout } = phaseOneEntries
  const status = { entityId: 'component-status', versionId: 'version-status-initial', kind: 'component' }
  project.entities[status.entityId] = { id: status.entityId, kind: status.kind, name: 'Status text' }
  project.versions[status.versionId] = {
    ...project.versions[component.versionId],
    id: status.versionId,
    entityId: status.entityId,
    structure: { element: 'span', content: 'message', styles: {} },
    properties: { message: { kind: 'text', value: 'Available' } },
    contract: { purpose: 'status', intendedUse: 'Display availability.', behaviour: [], accessibility: [] },
  }

  assert.deepEqual(listRegionOptions(project, pattern, 'primary-action'), [component])
  assert.deepEqual(listRegionOptions(project, layout, 'content'), [component, pattern])

  const supportingRegion = project.versions[pattern.versionId].regions[1]
  supportingRegion.accepts.purposes.push('status')
  assert.deepEqual(listRegionOptions(project, pattern, 'supporting-action'), [component, status])

  supportingRegion.items.push(status)
  const composition = resolveComposition(project, layout)
  const [resolvedPattern] = composition.regions[0].items
  assert.deepEqual(resolvedPattern.regions[1].items[0].element, { element: 'span', content: 'Available', styles: {} })
})

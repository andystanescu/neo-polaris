import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { compositionReactDownload, foundationReactDownload, workspaceReactDownload } from '../src/domain/react-export.ts'
import { phaseOneEntries, phaseOneProject } from '../src/fixtures/phase-one.ts'
import { figmaSegmentId, figmaSegmentedControlId, prepareSegmentedPattern } from '../src/domain/segmented-pattern.ts'
import { resolveComposition } from '../src/domain/composition.ts'
import { componentCells, openComponent, selectedComponentVersion } from '../src/domain/component-editor.ts'
import { configureFilterTagLibrary, figmaFilterTagGroupId, figmaFilterTagId, moveFilterTagGroupToPatterns } from '../src/domain/filter-tag-design.ts'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'

function importReactDownload(source) {
  const js = stripTypeScriptTypes(source).replace("from 'react'", `from '${import.meta.resolve('react')}'`)
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}

test('Filter Tag and Filter Tag Group match the source matrix and export with published bindings', async () => {
  const tag = { id: figmaFilterTagId, kind: 'component', name: 'Filter Tag' }
  const group = { id: figmaFilterTagGroupId, kind: 'pattern', name: 'Filter Tag Group' }
  const colours = { 'colour.bg.surface': '#fff', 'colour.bg.inverse': '#152039', 'colour.grey.900': '#222833', 'colour.border/focus': '#248179' }
  const workspace = { name: 'Polaris', madeBy: '', project: { schemaVersion: 1,
    foundations: { colours: { ...colours, 'colour.bg.inverse': '#ff0000' }, spacing: {}, radii: {}, breakpoints: {} }, versions: {},
    entities: { [tag.id]: tag, [group.id]: group } }, colourHistory: [{ savedAt: '2026-12-01T00:00:00Z', colours,
      publication: { at: '2026-12-01T00:00:00Z', acknowledgedFailures: 0 }, settings: { bindings: { 'colour.bg.inverse': { dark: 'colour.grey.900' } } } }] }
  const release = publishedFoundationState(workspace)
  const project = configureFilterTagLibrary(workspace.project, release.project.foundations, '2026-12-02T00:00:00Z')
  const [tagVersion, groupVersion] = Object.values(project.versions)
  const cells = componentCells(openComponent(tagVersion))
  assert.equal(cells.length, 28)
  assert.equal(cells.some(cell => cell.variant === 'More' && cell.state === 'Disabled'), false)
  assert.equal(groupVersion.kind, 'pattern')
  assert.equal(groupVersion.regions[0].items[0].versionId, tagVersion.id)
  assert.deepEqual(tagVersion.properties.inverseFill, { kind: 'colours', token: 'colour.bg.inverse' })

  const source = path => readFileSync(new URL('../src/app/' + path, import.meta.url), 'utf8')
  const assets = { css: source('filter-tag.css'), check: source('assets/icon-tag-check.svg'),
    remove: source('assets/icon-tag-x.svg'), chevron: source('assets/icon-tag-chevron.svg') }
  const exportFor = async (version, entity) => (await importReactDownload(compositionReactDownload({ ...release.project,
    versions: { ...project.versions, [version.id]: version } }, version, entity, release.bindings, undefined, assets).source)).default
  const Tag = await exportFor(selectedComponentVersion(tagVersion, { variant: 'Selected', size: 'Large', state: 'Focus' }), tag)
  const tagMarkup = renderToStaticMarkup(createElement(Tag, { mode: 'dark', state: 'Focus' }))
  assert.match(tagMarkup, /aria-pressed="true"/)
  assert.match(tagMarkup, /--filter-height:44px/)
  assert.match(tagMarkup, /--filter-inverseFill:#222833/)
  assert.match(tagMarkup, /data-preview-state="focus"/)
  assert.doesNotMatch(tagMarkup, /#ff0000|\.\/assets\/icon-tag-/)
  const Group = await exportFor({ ...groupVersion, properties: { ...groupVersion.properties, layout: { kind: 'text', value: 'collapsed' } } }, group)
  const groupMarkup = renderToStaticMarkup(createElement(Group))
  assert.match(groupMarkup, /aria-live="polite"[^>]*>Showing 8 of 34 articles/)
  assert.match(groupMarkup, /aria-expanded="false"[^>]*><span[^>]*>6 more/)
  assert.equal([...groupMarkup.matchAll(/aria-pressed="true"/g)].length, 2)
  assert.equal([...groupMarkup.matchAll(/<button /g)].length, 8)
  assert.match(renderToStaticMarkup(createElement(Group, { layout: 'Wrapped' })), /Research &amp; Evidence/)
  const layout = { id: 'filter-page', name: 'Filter page', kind: 'layout' }
  const layoutVersion = { id: 'filter-page-v1', kind: 'layout', entityId: layout.id, number: '1.0', properties: {}, regions: [{
    id: 'filters', accepts: { kinds: ['pattern'], purposes: ['selection'], minItems: 1, maxItems: 1 },
    base: { flow: 'row', alignment: 'start', gap: 'spacing.sm' }, responsive: [],
    items: [{ kind: 'pattern', entityId: group.id, versionId: groupVersion.id }],
  }] }
  const layoutExport = compositionReactDownload({ ...project, entities: { ...project.entities, [layout.id]: layout },
    foundations: { ...release.project.foundations, spacing: { 'spacing.sm': 8 } },
    versions: { ...project.versions, [layoutVersion.id]: layoutVersion } }, layoutVersion, layout, release.bindings, undefined, assets)
  const Layout = (await importReactDownload(layoutExport.source)).default
  assert.match(renderToStaticMarkup(createElement(Layout)), /role="group".*Showing 8 of 34 articles/)

  const legacy = { ...project, entities: { ...project.entities, [group.id]: { ...group, kind: 'component' } },
    versions: { ...project.versions, [groupVersion.id]: { ...groupVersion, kind: 'component',
      structure: { element: 'span', presentation: 'filter-tag-group', styles: {}, filterTag: groupVersion.regions[0].items[0] } } } }
  const migrated = moveFilterTagGroupToPatterns(legacy)
  assert.equal(migrated.entities[group.id].kind, 'pattern')
  assert.equal(migrated.versions[groupVersion.id].kind, 'pattern')
  assert.equal(migrated.versions[groupVersion.id].regions[0].items[0].versionId, tagVersion.id)
  assert.equal(moveFilterTagGroupToPatterns(migrated), migrated)
})

test('configures the Figma Segment matrix and exports the selectable pattern in both modes', async () => {
  const segment = { id: figmaSegmentId, kind: 'component', name: 'Segment' }
  const control = { id: figmaSegmentedControlId, kind: 'pattern', name: 'Segmented Control' }
  const foundations = {
    colours: { 'colour.bg.subtle': '#f5f0e8', 'colour.bg.surface': '#fff', 'colour.plum.900': '#151127' },
    radii: { 'radius.control.small': 6, 'radius.control.medium': 10 },
    spacing: { 'spacing.sm': 8, 'spacing.xs': 4 }, breakpoints: {},
    typography: { 'typography.label.small': { fontSize: 12, lineHeight: 16, lineHeightUnit: 'px' } },
  }
  const project = prepareSegmentedPattern({ schemaVersion: 1, foundations, versions: {}, entities: { [segment.id]: segment, [control.id]: control } },
    foundations, '2026-12-07T12:00:00Z')
  const componentVersion = Object.values(project.versions).find(version => version.kind === 'component')
  const patternVersion = Object.values(project.versions).find(version => version.kind === 'pattern')
  assert.equal(openComponent(componentVersion).type, 'Segment')
  assert.equal(componentCells(openComponent(componentVersion)).length, 6)
  assert.deepEqual(openComponent(componentVersion).sizes, ['Default'])
  assert.deepEqual(componentVersion.properties.radius, { kind: 'radii', token: 'radius.control.small' })
  assert.deepEqual(componentVersion.properties.typeStyle, { kind: 'typography', token: 'typography.label.small' })
  const resolved = resolveComposition(project, { kind: 'pattern', entityId: control.id, versionId: patternVersion.id })
  assert.deepEqual(resolved.segmented.options.map(({ label }) => label), ['Provided', 'N/A'])
  const bindings = { 'colour.bg.subtle': { dark: 'colour.plum.900' } }
  const Pattern = (await importReactDownload(compositionReactDownload(project, patternVersion, control, bindings).source)).default
  const patternMarkup = renderToStaticMarkup(createElement(Pattern, { mode: 'dark' }))
  assert.match(patternMarkup, /role="radiogroup" aria-label="Availability"/)
  assert.match(patternMarkup, /background-color:#151127/)
  assert.equal([...patternMarkup.matchAll(/type="radio"/g)].length, 2)
  assert.equal([...patternMarkup.matchAll(/checked=""/g)].length, 1)
  const Segment = (await importReactDownload(compositionReactDownload(project, componentVersion, segment).source)).default
  const segmentMarkup = renderToStaticMarkup(createElement(Segment, { label: 'Selected option', selected: true, state: 'Focus' }))
  assert.match(segmentMarkup, /data-state="focus"/)
  assert.match(segmentMarkup, /checked=""/)
  assert.match(segmentMarkup, /Selected option/)
  assert.equal(prepareSegmentedPattern(project, foundations, ''), undefined)
})

test('downloads importable Foundation tokens and a React icon component', async () => {
  const spacing = foundationReactDownload('spacing', { 'spacing.layout.large': 24 })
  assert.equal(spacing.name, 'polaris-spacing.ts')
  assert.deepEqual((await importReactDownload(spacing.source)).spacing, { 'spacing/layout/large': 24 })

  const icon = foundationReactDownload('icons', { 'icons.arrow.left': '<svg xmlns="http://www.w3.org/2000/svg"/>' })
  const { Icon } = await importReactDownload(icon.source)
  const markup = renderToStaticMarkup(createElement(Icon, { name: 'icons/arrow/left', alt: 'Back' }))
  assert.match(markup, /<img [^>]*src="data:image\/svg\+xml[^"]*"[^>]*alt="Back"/)

  const workspace = await importReactDownload(workspaceReactDownload('workspace', phaseOneProject.foundations).source)
  assert.equal(workspace.radii['radius/action'], 10)
  assert.equal(workspace.colours['colour/action/fill'], '#f97316')
  assert.equal(typeof workspace.Icon, 'function')
})

test('downloads React compositions with proper elements, modes and responsive arrangements', async () => {
  const project = { ...phaseOneProject, foundations: { ...phaseOneProject.foundations, colours: {
    ...phaseOneProject.foundations.colours, 'colour.brand.900': '#223344',
  } } }
  const bindings = { 'colour.action.fill': { dark: 'colour.brand.900' } }
  for (const { entityId, versionId, kind } of Object.values(phaseOneEntries)) {
    const file = compositionReactDownload(project, project.versions[versionId], project.entities[entityId], bindings)
    assert.match(file.name, /-v1\.0\.tsx$/)
    const { default: Composition } = await importReactDownload(file.source)
    const light = renderToStaticMarkup(createElement(Composition, { width: 480 }))
    const dark = renderToStaticMarkup(createElement(Composition, { width: 1000, mode: 'dark' }))
    assert.match(light, /<button type="button" data-polaris-focus="" style="background-color:#f97316[^"]*">Get started<\/button>/)
    assert.match(light, /:focus-visible .*outline-offset: var\(--polaris-focus-offset\)/)
    assert.match(light, /--polaris-focus-offset:0px/)
    assert.match(dark, /background-color:#223344/)
    if (kind !== 'component') {
      assert.match(light, /flex-direction:column/)
      assert.match(dark, /flex-direction:row/)
    }
  }
})

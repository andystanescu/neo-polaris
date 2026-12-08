import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assetDependencyGraph, dependencyConnections, entityAssetId, foundationAssetId, foundationEditorHref, transitiveAssetDependencies } from '../src/domain/asset-dependencies.ts'
import { elementReactDownload } from '../src/domain/element-react-export.ts'
import { reactDependencyFiles } from '../src/domain/react-download-package.ts'
import { compositionReactDownload } from '../src/domain/react-export.ts'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'
import { openDimensions } from '../src/domain/dimensions.ts'
import { phaseOneEntries as refs, phaseOneProject } from '../src/fixtures/phase-one.ts'

test('links a foundation shade through a semantic token and exact component and pattern versions to a layout', () => {
  const project = structuredClone(phaseOneProject)
  project.foundations.colours['colour.brand.500'] = '#ff6600'
  const old = project.versions[refs.component.versionId]
  project.versions.next = { ...old, id: 'next', number: '1.1', properties: { ...old.properties,
    fill: { kind: 'text', value: '#000000' } } }
  const graph = assetDependencyGraph(project, { colourBindings: { 'colour.action.fill': { light: 'colour.brand.500' } } })
  const shade = foundationAssetId('colours', 'colour.brand.500')
  const semantic = foundationAssetId('colours', 'colour.action.fill')
  const component = entityAssetId(refs.component.entityId, refs.component.versionId)
  const pattern = entityAssetId(refs.pattern.entityId, refs.pattern.versionId)
  const layout = entityAssetId(refs.layout.entityId, refs.layout.versionId)
  assert.deepEqual(graph.usedBy(shade).map(({ asset }) => asset.id), [semantic])
  assert.deepEqual(graph.usedBy(semantic).map(({ asset }) => asset.id), [component])
  assert.deepEqual(graph.usedBy(component).map(({ asset }) => asset.id), [pattern])
  assert.deepEqual(graph.usedBy(pattern).map(({ asset }) => asset.id), [layout])
  assert.deepEqual(graph.usedBy(entityAssetId(refs.component.entityId, 'next')), [])
  assert.deepEqual(dependencyConnections(graph, component, 'usedBy', false), graph.usedBy(component))
  assert.deepEqual(dependencyConnections(graph, component, 'usedBy', true).map(({ asset, indirect }) => [asset.id, Boolean(indirect)]),
    [[pattern, false], [layout, true]])
  const expanded = dependencyConnections(graph, layout, 'uses', true)
  assert.equal(expanded.find(({ asset }) => asset.id === component)?.indirect, true)
  assert.equal(expanded.find(({ asset }) => asset.id === pattern)?.indirect, undefined)
  assert.equal(expanded.filter(({ asset }) => asset.id === component).length, 1)
  assert.ok(graph.uses(layout).some(({ asset }) => asset.id === foundationAssetId('spacing', 'spacing.region')))
  assert.ok(graph.uses(pattern).some(({ asset }) => asset.id === foundationAssetId('breakpoints', 'breakpoint.wide')))
  const bundled = transitiveAssetDependencies(graph, layout).map(asset => asset.id)
  for (const id of [pattern, component, semantic, shade]) assert.ok(bundled.includes(id))
  assert.equal(new Set(bundled).size, bundled.length)
  assert.equal(foundationEditorHref('spacing', 'spacing.region'), '#foundations/dimensions/spacing/spacing.region')
  assert.equal(foundationEditorHref('elevation', 'elevation.3'), '#foundations/elevation/levels/elevation.3')
  assert.equal(foundationEditorHref('icons', 'arrow/right'), '#foundations/icons/library/arrow%2Fright')
})

test('exports a layout by itself with responsive slots and no component or pattern source', () => {
  const project = structuredClone(phaseOneProject)
  const version = project.versions[refs.layout.versionId]
  delete project.versions[refs.pattern.versionId]
  delete project.versions[refs.component.versionId]
  const output = elementReactDownload(project, version, project.entities[version.entityId], {})
  assert.match(output.source, /"id": "content"/)
  assert.match(output.source, /"from": 768/)
  assert.match(output.source, /slots\[region.id\]/)
  assert.doesNotMatch(output.source, /version-cta-initial|component-button|Get started/)
})

test('React bundles include the exact transitive versions and only the published Foundation values they reference', () => {
  const project = structuredClone(phaseOneProject)
  project.foundations.colours['colour.unused'] = '#FF00FF'
  const active = '2026-12-08T12:00:00.000Z'
  const release = publishedFoundationState({ name: 'Test', madeBy: 'Test', project,
    colourHistory: [{ savedAt: active, colours: project.foundations.colours, publication: { at: active, acknowledgedFailures: 0 } }],
    dimensionsHistory: [{ savedAt: active, publishedAt: active, settings: openDimensions(project.foundations) }],
    simpleFoundationHistory: { breakpoints: [{ savedAt: active, publishedAt: active, values: project.foundations.breakpoints }] },
  })
  for (const [reference, expected] of [[refs.component, []], [refs.pattern, ['dependencies/components/button-v1.0.tsx']],
    [refs.layout, ['dependencies/components/button-v1.0.tsx', 'dependencies/patterns/call-to-action-v1.0.tsx']]]) {
    const version = release.project.versions[reference.versionId]
    const files = reactDependencyFiles(release.project, version, release,
      entry => compositionReactDownload(release.project, entry, project.entities[entry.entityId], release.bindings))
    assert.deepEqual(files.slice(1, -1).map(file => file.name).sort(), expected)
    assert.equal(files.at(-1).name, 'dependencies/foundations.ts')
    assert.match(files.at(-1).source, /colour.action.fill/)
    assert.doesNotMatch(files.at(-1).source, /colour.unused/)
  }
})

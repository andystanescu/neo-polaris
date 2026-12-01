import assert from 'node:assert/strict'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { compositionReactDownload, foundationReactDownload, workspaceReactDownload } from '../src/domain/react-export.ts'
import { phaseOneEntries, phaseOneProject } from '../src/fixtures/phase-one.ts'

function importReactDownload(source) {
  const js = stripTypeScriptTypes(source).replace("from 'react'", `from '${import.meta.resolve('react')}'`)
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}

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

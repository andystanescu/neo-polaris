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
import { changeTagBehaviour, componentCells, componentTypes, makeComponentVersion, openComponent, selectedComponentVersion } from '../src/domain/component-editor.ts'
import { configureFilterTagLibrary, figmaFilterTagGroupId, figmaFilterTagId, moveFilterTagGroupToPatterns } from '../src/domain/filter-tag-design.ts'
import { publishedFoundationState } from '../src/domain/foundation-publication.ts'
import { addComponentAxis, changeInputOption, changeTextInputFormat, componentChecks, componentStateRows, makeTextInputFamily,
  renameComponentAxis, variantComponentStates } from '../src/domain/component-editor.ts'
import { figmaInputVersion, figmaPasswordInputId, figmaSearchFieldId, figmaTextInputId, makeTextInputVersion } from '../src/domain/text-input-design.ts'

function importReactDownload(source) {
  const js = stripTypeScriptTypes(source).replace("from 'react'", `from '${import.meta.resolve('react')}'`)
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}

const inputAssets = Object.fromEntries(Object.entries({ css: 'text-input-design.css', eye: 'assets/eye.svg',
  eyeOff: 'assets/icon-eye-off.svg', alert: 'assets/icon-alert-triangle.svg', search: 'assets/icon-search.svg', clear: 'assets/icon-x.svg' })
  .map(([key, path]) => [key, readFileSync(new URL('../src/app/' + path, import.meta.url), 'utf8')]))

test('Text Input and Password Input share a contract and export accessible native fields', async () => {
  const foundations = { colours: { 'colour.border.control': '#7a879f', 'colour.border.control-dark': '#8899aa' },
    spacing: {}, radii: {}, breakpoints: {} }
  const bindings = { 'colour.border.control': { dark: 'colour.border.control-dark' } }
  for (const password of [false, true]) {
    const entity = { id: password ? figmaPasswordInputId : figmaTextInputId, name: password ? 'Password Input' : 'Text Input', kind: 'component' }
    const version = { ...makeTextInputVersion(entity.id, password ? 'Password' : 'Component name', foundations,
      password ? 'password' : 'text'), id: 'input-v1' }
    const settings = openComponent(version)
    assert.equal(settings.type, 'Text Input')
    assert.deepEqual(settings.variants, ['Default'])
    assert.deepEqual(settings.sizes, ['M'])
    assert.deepEqual(componentStateRows(settings), ['Default', 'Hover', 'Focus', 'Filled', ...(password ? ['Revealed'] : []), 'Error', 'Disabled'])
    assert.deepEqual(version.properties.border, { kind: 'colours', token: 'colour.border.control' })
    const converted = changeTextInputFormat(version, password ? 'text' : 'password')
    assert.equal(openComponent(converted).type, 'Text Input')
    assert.equal(componentCells(openComponent(converted)).length, password ? 6 : 7)
    assert.deepEqual(componentCells(openComponent(changeTextInputFormat(converted, password ? 'password' : 'text'))), componentCells(settings))
    const project = { schemaVersion: 1, foundations, entities: { [entity.id]: entity }, versions: { [version.id]: version } }
    const { name, source } = compositionReactDownload(project, version, entity, bindings, undefined, undefined, inputAssets)
    assert.equal(name, (password ? 'password-input' : 'text-input') + '-v1.0.tsx')
    assert.doesNotMatch(source, /north-star|\.\/assets\//)
    assert.match(source, /data:image\/svg\+xml/)
    const { default: Input } = await importReactDownload(source)
    const html = renderToStaticMarkup(createElement(Input, { id: 'field', name: 'sample', error: 'Try again.', mode: 'dark' }))
    assert.match(html, /<label for="field"/)
    assert.match(html, /--text-input-border:#8899aa/)
    assert.match(html, /aria-invalid="true" aria-describedby="field-description"/)
    assert.match(html, /id="field-description"[^>]*>/)
    assert.match(html, new RegExp('type="' + (password ? 'password' : 'text') + '"'))
    if (password) {
      assert.match(html, /aria-label="Show password" aria-pressed="false" aria-controls="field"/)
      const revealed = renderToStaticMarkup(createElement(Input, { state: 'Revealed', defaultValue: 'sample' }))
      assert.match(revealed, /type="text"[^>]* value="sample"/)
      assert.match(revealed, /aria-label="Hide password" aria-pressed="true"/)
      const disabled = renderToStaticMarkup(createElement(Input, { state: 'Disabled' }))
      assert.match(disabled, /<input[^>]* disabled=""/)
      assert.match(disabled, /<button[^>]* disabled=""/)
    } else {
      assert.doesNotMatch(html, /<button/)
    }
  }
})

test('Search Field is a Text Input configuration with the Figma states and an accessible React export', async () => {
  const entity = { id: figmaSearchFieldId, name: 'Search Field', kind: 'component' }
  const foundations = { colours: {}, spacing: { 'spacing.lg': 16 }, radii: { 'radius.full': 999 }, breakpoints: {} }
  const version = { ...figmaInputVersion(entity.id, foundations), id: 'search-v1' }
  const settings = openComponent(version)
  assert.equal(settings.type, 'Text Input')
  assert.equal(settings.inputFormat, 'search')
  assert.deepEqual(settings.variants, ['Default'])
  assert.deepEqual(settings.sizes, ['M'])
  assert.deepEqual(componentStateRows(settings), ['Default', 'Hover', 'Focus', 'Filled', 'Disabled'])
  const converted = changeTextInputFormat(makeTextInputVersion(entity.id, 'Search', foundations), 'search', foundations)
  assert.deepEqual(converted.properties.radius, version.properties.radius)
  assert.deepEqual(converted.properties.placeholder, version.properties.placeholder)
  const project = { schemaVersion: 1, foundations, entities: { [entity.id]: entity }, versions: { [version.id]: version } }
  const { name, source } = compositionReactDownload(project, version, entity, {}, undefined, undefined, inputAssets)
  assert.equal(name, 'search-field-v1.0.tsx')
  assert.doesNotMatch(source, /\.\/assets\//)
  const { default: SearchField } = await importReactDownload(source)
  const markup = props => renderToStaticMarkup(createElement(SearchField, props)).split('</style>')[1]
  const empty = markup({})
  assert.match(empty, /role="search"/)
  assert.match(empty, /type="search"[^>]*aria-label="Search"/)
  assert.match(empty, /class="form-icon form-icon-search"/)
  assert.match(empty, /<kbd[^>]*>Ctrl K<\/kbd>/)
  assert.doesNotMatch(empty, /Clear search/)
  assert.match(markup({ defaultValue: 'button' }), /<button type="button"[^>]*aria-label="Clear search"/)
  assert.match(markup({ value: 'button', onChange() {} }), /aria-label="Clear search"/)
  const disabled = markup({ state: 'Disabled', defaultValue: 'button' })
  assert.match(disabled, /<input[^>]* disabled=""/)
  assert.doesNotMatch(disabled, /Clear search/)
})

test('one Text Input version exports all four native variants and keeps their separate state bindings', async () => {
  const entity = { id: figmaTextInputId, name: 'Text Input', kind: 'component' }
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  const search = makeTextInputVersion(figmaSearchFieldId, 'Library search', foundations, 'search')
  const source = { ...search, properties: { ...search.properties, placeholder: { kind: 'text', value: 'Find an item' } } }
  const version = { ...makeTextInputFamily(entity.id, 'Title', foundations, { Search: source }), id: 'input-family-v1' }
  const settings = openComponent(version)
  assert.deepEqual(settings.variants, ['Text', 'Textarea', 'Password', 'Search'])
  assert.deepEqual(variantComponentStates(settings, 'Textarea'), ['Default', 'Focus', 'Filled', 'Error', 'Disabled'])
  assert.deepEqual(variantComponentStates(settings, 'Search'), ['Default', 'Hover', 'Focus', 'Filled', 'Disabled'])
  assert.equal(variantComponentStates(settings, 'Password').includes('Revealed'), true)
  const renamed = renameComponentAxis(version, 'variants', 'Search', 'Find')
  assert.deepEqual(variantComponentStates(openComponent(renamed), 'Find'), variantComponentStates(settings, 'Search'))
  const project = { schemaVersion: 1, foundations, entities: { [entity.id]: entity }, versions: { [version.id]: renamed } }
  const { source: react } = compositionReactDownload(project, renamed, entity, {}, undefined, undefined, inputAssets,
    { variant: 'Find', state: 'Focus', size: 'M' })
  const { default: Input } = await importReactDownload(react)
  const markup = props => renderToStaticMarkup(createElement(Input, props)).split('</style>')[1]
  assert.match(markup({}), /placeholder="Find an item"[^>]*type="search"/)
  assert.match(markup({ variant: 'Textarea', defaultValue: 'First\nSecond' }), /<textarea[^>]*maxlength="280"[^>]*>First\nSecond<\/textarea>/i)
  assert.match(markup({ variant: 'Textarea', defaultValue: 'First\nSecond' }), /12 \/ 280/)
  assert.match(markup({ variant: 'Password' }), /type="password"/)
  assert.match(markup({ variant: 'Text' }), /type="text"/)
})

test('input contract settings are shared across a variant and remain configurable in the React export', async () => {
  const entity = { id: figmaTextInputId, name: 'Text Input', kind: 'component' }
  const foundations = { colours: {}, spacing: {}, radii: {}, breakpoints: {} }
  const cell = (variant, size = 'M', state = 'Default') => ({ variant, size, state })
  let version = { ...makeTextInputFamily(entity.id, 'Title', foundations), id: 'input-settings-v1' }
  version = addComponentAxis(version, cell('Password'), 'sizes', 'L')
  const settings = [
    ['Password', 'startMasked', 'false'], ['Password', 'showVisibilityToggle', 'false'], ['Password', 'autocomplete', 'new-password'],
    ['Textarea', 'growth', 'auto'], ['Textarea', 'minRows', '2'], ['Textarea', 'maxRows', '4'], ['Textarea', 'maxLength', ''],
    ['Text', 'keyboard', 'email'], ['Text', 'autocomplete', 'email'], ['Text', 'required', 'true'], ['Text', 'readOnly', 'true'],
    ['Search', 'shortcut', 'Alt+Shift+H'], ['Search', 'showClear', 'false'],
  ]
  for (const [variant, key, value] of settings) version = changeInputOption(version, cell(variant, 'L', 'Focus'), key, value)
  for (const size of ['M', 'L']) for (const state of ['Default', 'Focus', 'Filled']) {
    assert.equal(selectedComponentVersion(version, cell('Password', size, state)).properties.startMasked.value, 'false')
    assert.equal(selectedComponentVersion(version, cell('Text', size, state)).properties.startMasked, undefined)
  }
  const conflicted = changeInputOption(version, cell('Search'), 'shortcut', 'Mod+K')
  assert.ok(componentChecks(conflicted, cell('Search'), foundations, {}).some(check => check.result === 'warning' && check.fix?.property === 'shortcut'))
  const project = { schemaVersion: 1, foundations, entities: { [entity.id]: entity }, versions: { [version.id]: version } }
  const { source } = compositionReactDownload(project, version, entity, {}, undefined, undefined, inputAssets)
  const { default: Input } = await importReactDownload(source)
  const markup = props => renderToStaticMarkup(createElement(Input, props)).split('</style>')[1]
  assert.match(markup({ variant: 'Text' }), /required="" readonly="" inputMode="email"[^>]*autoComplete="email"/i)
  assert.match(markup({ variant: 'Password' }), /type="text"[^>]*autoComplete="new-password"/i)
  assert.doesNotMatch(markup({ variant: 'Password' }), /field-reveal/)
  assert.match(markup({ variant: 'Textarea' }), /--text-input-min-rows:2;--text-input-max-rows:4[^>]*data-growth="auto"/)
  assert.doesNotMatch(markup({ variant: 'Textarea' }), /maxlength=/i)
  assert.match(markup({ variant: 'Search' }), /aria-keyshortcuts="Alt\+Shift\+H"[^]*Alt Shift H/)
  assert.doesNotMatch(markup({ variant: 'Search', defaultValue: 'example' }), /Clear search/)
})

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
  assert.equal(openComponent(tagVersion).type, 'Tag')
  assert.equal(componentTypes.includes('Filter Tag'), false)
  const legacyTag = { ...tagVersion, editor: { ...tagVersion.editor, type: 'Filter Tag' } }
  assert.equal(openComponent(legacyTag).type, 'Tag')
  assert.deepEqual(componentCells(openComponent(legacyTag)), componentCells(openComponent(tagVersion)))
  const plainTag = makeComponentVersion(tag.id, 'Custom label', 'Tag')
  const newFilter = changeTagBehaviour(plainTag, 'filter', release.project.foundations)
  assert.equal(newFilter.properties.label.value, 'Custom label')
  assert.equal(newFilter.properties.height.value, '36px')
  assert.equal(componentCells(openComponent(newFilter)).length, 28)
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
  const labelVersion = changeTagBehaviour(tagVersion, 'label', release.project.foundations)
  assert.equal(componentCells(openComponent(labelVersion)).length, 28)
  assert.deepEqual(labelVersion.properties, tagVersion.properties)
  const Label = await exportFor(labelVersion, tag)
  assert.match(renderToStaticMarkup(createElement(Label)), /<span class="filter-tag"/)
  assert.doesNotMatch(renderToStaticMarkup(createElement(Label)), /<button|aria-pressed/)
  assert.deepEqual(changeTagBehaviour(labelVersion, 'filter', release.project.foundations).editor.cells, tagVersion.editor.cells)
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

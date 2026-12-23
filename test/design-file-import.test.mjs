import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import { readWorkspaceImportFiles } from '../src/app/workspace-bundle.ts'
import { getImportJobs, getReviewAreas } from '../src/app/onboarding-import.ts'
import { addCssComponents, cssImportSelection } from '../src/domain/css-component-import.ts'
import { addComponentAxis, changeComponentBinding, componentCells, openComponent, selectedComponentVersion } from '../src/domain/component-editor.ts'
import { zipFiles } from '../src/domain/zip-files.ts'
import { compositionReactDownload } from '../src/domain/react-export.ts'
import { readImportZip } from '../src/domain/read-import-zip.ts'
import { emptyWorkspaceProject, mergeImportedColourBindings, protectWorkspaceImports, recordWorkspaceImport,
  reconcileJsonTokenFiles } from '../src/domain/workspace-import.ts'

const signal = new AbortController().signal
const inventory = {
  schemaVersion: 2, name: 'Sample inventory',
  primitives: { colour: { '--colour-sand-50': { value: '#fff' }, '--colour-sand-950': { value: '#111' } } },
  semanticTokens: { modes: ['light', 'dark'], colour: { '--bg-canvas': { light: '#fff', dark: '#111' } } },
  foundations: { spacing: { '--space-200': { value: '16px' } }, typography: { classes: {} },
    brandAndIcons: { assets: ['public/brand.svg'] } },
}
const inventoryFile = data => new File([JSON.stringify(data)], 'platform-design-inventory.json')

function apply(review, workspace = { name: 'Import test', madeBy: '', project: emptyWorkspaceProject }) {
  const areas = getReviewAreas(review.foundations, false, review.colourModes)
  const selected = new Set([...areas.flatMap(area => area.items.map(item => item.id)),
    ...review.cssComponents.map(item => cssImportSelection(item.id))])
  const foundations = getImportJobs(areas, selected, false, review.cssComponents.length > 0)
    .reduce((draft, job) => job.run(draft), workspace.project)
  const project = addCssComponents(foundations, review.cssComponents, selected, workspace.project.foundations)
  const semanticColourBindings = mergeImportedColourBindings(review, selected, workspace.semanticColourBindings,
    workspace.project.foundations.colours, project.foundations.colours)
  return recordWorkspaceImport({ ...workspace, project, semanticColourBindings }, review, selected)
}

test('imports ready tokens first and keeps mapping and local edits when the inventory is uploaded again', async () => {
  const { reviewed, errors } = await readWorkspaceImportFiles([inventoryFile(inventory)], signal)
  assert.deepEqual(errors, [])
  const workspace = apply(reconcileJsonTokenFiles(reviewed))
  assert.deepEqual(workspace.pendingImportAssets, ['public/brand.svg'])
  assert.equal(workspace.project.foundations.spacing['spacing.200'], 16)
  assert.deepEqual(workspace.semanticColourBindings['colour.bg.canvas'], { light: 'colour.sand.50', dark: 'colour.sand.950' })
  const edited = { ...workspace, project: { ...workspace.project, foundations: { ...workspace.project.foundations,
    spacing: { 'spacing.200': 24 } } }, semanticColourBindings: { ...workspace.semanticColourBindings,
    'colour.bg.canvas': { light: 'colour.sand.950', dark: 'colour.sand.50' } } }
  const nextSource = structuredClone(inventory)
  nextSource.foundations.spacing['--space-200'].value = '20px'
  nextSource.foundations.spacing['--space-300'] = { value: '32px' }
  const next = await readWorkspaceImportFiles([inventoryFile(nextSource)], signal, edited.project.foundations, edited.semanticColourBindings)
  const review = protectWorkspaceImports(reconcileJsonTokenFiles(next.reviewed, edited.project.foundations.colours, [], edited.project.foundations), edited)
  assert.ok(review.kept.includes('spacing.200'))
  assert.ok(review.kept.includes('colour.bg.canvas'))
  const result = apply(review, edited)
  assert.deepEqual(result.project.foundations.spacing, { 'spacing.200': 24, 'spacing.300': 32 })
  assert.deepEqual(result.semanticColourBindings['colour.bg.canvas'], edited.semanticColourBindings['colour.bg.canvas'])
})

test('opens a ZIP with CSS and JSON, imports editable states and exports React while retaining unresolved CSS', async () => {
  const source = `@import "theme.css";
    :root { --inset: 10px; }
    button.action { color: var(--bg-canvas); padding: var(--inset); gap: var(--space-100); border-radius: var(--missing); }
    button.action:hover { opacity: .8; }
    button.action:focus-visible { outline: 2px solid #314159; }
    @media (max-width: 30rem) { button.action { padding: 6px; } }
    button.action::before { content: "★"; }
    .badge { display: inline-flex; background-color: rgb(10, 20, 30); }
    .badge:hover { color: blue; }
  `
  const zip = await zipFiles([{ name: 'tokens/inventory.json', blob: inventoryFile(inventory) },
    { name: 'styles/components.css', blob: new Blob([source]) }])
  const { reviewed, errors } = await readWorkspaceImportFiles([new File([zip], 'bundle.zip')], signal)
  assert.deepEqual(errors, [])
  const review = reconcileJsonTokenFiles(reviewed)
  assert.equal(review.cssComponents.length, 2)
  assert.ok(review.unsupported.some(item => item.reason.includes('@import')))
  const foundations = { ...emptyWorkspaceProject.foundations, colours: { 'colour.bg.canvas': '#f6f6f6' },
    spacing: { 'spacing.100': 8 } }
  const project = addCssComponents(emptyWorkspaceProject, review.cssComponents,
    new Set(review.cssComponents.map(item => cssImportSelection(item.id))), foundations)
  const action = project.versions['css-component-action-v1']
  assert.deepEqual(action.properties.color, { kind: 'colours', token: 'colour.bg.canvas' })
  assert.deepEqual(action.properties.padding, { kind: 'text', value: '10px' })
  assert.deepEqual(action.properties.borderRadius, { kind: 'text', value: '' })
  assert.ok(action.cssImport.findings.some(item => item.declaration.includes('--missing')))
  assert.ok(action.cssImport.findings.some(item => item.selector.startsWith('@media')))
  const hover = componentCells(openComponent(action)).find(cell => cell.state === 'Hover')
  assert.equal(selectedComponentVersion(action, hover).properties.opacity.value, '.8')
  const badge = project.versions['css-component-badge-v1']
  assert.ok(componentCells(openComponent(badge)).some(cell => cell.state === 'Hover'))
  const download = compositionReactDownload({ ...project, foundations }, action, project.entities[action.entityId])
  assert.match(download.name, /action-v1\.0\.tsx/)
  assert.match(download.source, /10px/)
  assert.match(download.source, /#f6f6f6/)
  assert.match(download.source, /"gap": 8/)
  const workspace = recordWorkspaceImport({ name: 'Import test', madeBy: '', project }, review,
    new Set(review.cssComponents.map(item => cssImportSelection(item.id))))
  assert.deepEqual(protectWorkspaceImports(review, workspace).cssComponents, [])
})

test('rejects ZIP entries that escape their own archive', async () => {
  const zip = await zipFiles([{ name: '../tokens.json', blob: inventoryFile(inventory) }])
  await assert.rejects(readImportZip(zip, signal), /invalid or duplicate file path/)
})

test('a CSS React download selects any variant and size with its own interaction states', async () => {
  const { reviewed } = await readWorkspaceImportFiles([new File([`
    .button { color: black; background: white; }
    .button:hover { background: silver; }
    .button:focus { color: blue; }
    .button:focus-visible { outline: 3px solid red; }
    .button:active { background: gray; }
    .button:disabled { color: gray; }
  `], 'button.css')], signal)
  const review = reconcileJsonTokenFiles(reviewed)
  const { project: imported } = apply(review)
  let version = imported.versions['css-component-button-v1']
  const initial = { variant: 'Default', size: 'Default', state: 'Default' }
  version = addComponentAxis(version, initial, 'variants', 'Quiet')
  version = addComponentAxis(version, initial, 'sizes', 'Large')
  const bind = (cell, property, value) => { version = changeComponentBinding(version, cell, property, { kind: 'text', value }) }
  const quiet = { ...initial, variant: 'Quiet' }
  const large = { ...initial, size: 'Large' }
  const quietLarge = { ...quiet, size: 'Large' }
  bind(quiet, 'color', 'purple')
  bind(large, 'backgroundColor', 'black')
  bind(quietLarge, 'backgroundColor', 'beige')
  bind({ ...quietLarge, state: 'Hover' }, 'backgroundColor', 'gold')
  bind({ ...quietLarge, state: 'Focus visible' }, 'outlineColor', 'green')
  bind({ ...quietLarge, state: 'Disabled' }, 'color', 'navy')
  const project = { ...imported, versions: { ...imported.versions, [version.id]: version } }
  const { name, source } = compositionReactDownload(project, version, project.entities[version.entityId],
    undefined, undefined, undefined, undefined, { ...quietLarge, state: 'Hover' })
  const compiled = ts.transpileModule(source, { fileName: name, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
  assert.deepEqual(compiled.diagnostics, [])

  let values = [], cursor = 0, lastKey
  const react = {
    createElement(type, props) { return { type, props } },
    useState(initial) {
      const index = cursor++
      values[index] ??= initial
      return [values[index], value => { values[index] = value }]
    },
  }
  const exports = {}
  new Function('require', 'exports', compiled.outputText)(() => react, exports)
  const render = props => {
    const element = exports.default(props)
    if (lastKey !== element.props.key) values = []
    lastKey = element.props.key
    cursor = 0
    return element.type(element.props).props
  }
  let activations = 0
  assert.equal(render({}).style.backgroundColor, 'beige')
  const enabled = { variant: 'Default', size: 'Default', onAction: id => { assert.equal(id, version.entityId); activations++ } }
  assert.equal(render(enabled).style.backgroundColor, 'white')
  render(enabled).onPointerEnter({ pointerType: 'mouse' })
  assert.equal(render(enabled).style.backgroundColor, 'silver')
  render(enabled).onFocus({ currentTarget: { matches: () => true } })
  assert.equal(render(enabled).style.backgroundColor, 'silver')
  assert.equal(render(enabled).style.color, 'blue')
  assert.equal(render(enabled).style.outline, '3px solid red')
  render(enabled).onPointerDown({ button: 0 })
  assert.equal(render(enabled).style.backgroundColor, 'gray')
  render(enabled).onPointerUp()
  render(enabled).onBlur()
  render(enabled).onPointerLeave()
  render(enabled).onClick()
  assert.equal(activations, 1)

  const disabled = render({ ...enabled, disabled: true })
  assert.equal(disabled.disabled, true)
  assert.equal(disabled.style.color, 'gray')
  assert.equal(disabled.style.backgroundColor, 'white')
  assert.equal(disabled.onPointerEnter, undefined)
  assert.equal(disabled.onClick, undefined)
  assert.equal(render(enabled).style.backgroundColor, 'white')

  assert.equal(render({ variant: 'Quiet', size: 'Default' }).style.color, 'purple')
  assert.equal(render({ variant: 'Default', size: 'Large' }).style.backgroundColor, 'black')
  const chosen = { variant: 'Quiet', size: 'Large' }
  assert.equal(render(chosen).style.backgroundColor, 'beige')
  render(chosen).onPointerEnter({ pointerType: 'mouse' })
  assert.equal(render(chosen).style.backgroundColor, 'gold')
  assert.equal(render(enabled).style.backgroundColor, 'silver')
  render(chosen).onFocus({ currentTarget: { matches: () => true } })
  assert.equal(render(chosen).style.outline, '2px solid green')
  assert.equal(render({ ...chosen, disabled: true }).style.color, 'navy')
  assert.equal(render({ ...chosen, disabled: true }).disabled, true)
})

test('duplicate file values and same-name workspace items can be chosen without creating duplicate records', async () => {
  const cssFile = (name, value) => new File([`.card { color: ${value}; }`], name)
  const tokens = (name, value) => new File([JSON.stringify({ 'spacing.content': { $type: 'dimension', $value: value } })], name)
  const workspace = apply(reconcileJsonTokenFiles((await readWorkspaceImportFiles([
    cssFile('old.css', 'black'), tokens('old.json', '12px'),
  ], signal)).reviewed))
  const original = workspace.project.entities['css-component-card']
  const project = { ...workspace.project, entities: { 'local-card': { ...original, id: 'local-card' } },
    versions: { old: { ...workspace.project.versions['css-component-card-v1'], id: 'old', entityId: 'local-card' } } }
  const current = { ...workspace, project }
  const { reviewed } = await readWorkspaceImportFiles([
    cssFile('one.css', 'green'), cssFile('two.css', 'blue'), tokens('one.json', '16px'), tokens('two.json', '24px'),
  ], signal)
  const initial = reconcileJsonTokenFiles(reviewed, {}, [], project.foundations)
  assert.equal(initial.decisions.length, 2)
  assert.equal(initial.cssComponents.length, 0)
  const selectedFiles = Object.fromEntries(initial.decisions.map(decision =>
    [decision.id, String(decision.options.findIndex(option => option.label.startsWith('two.')))]))
  const incoming = reconcileJsonTokenFiles(reviewed, {}, [], project.foundations, selectedFiles)
  const protectedReview = protectWorkspaceImports(incoming, current)
  assert.equal(protectedReview.foundations.spacing['spacing.content'], undefined)
  assert.equal(protectedReview.cssComponents.length, 0)
  assert.equal(protectedReview.decisions.filter(decision => decision.current).length, 2)
  const selected = { ...selectedFiles, ...Object.fromEntries(protectedReview.decisions.filter(decision => decision.current)
    .map(decision => [decision.id, '0'])) }
  const applied = apply(protectWorkspaceImports(incoming, current, undefined, selected), current)
  assert.deepEqual(Object.keys(applied.project.entities), ['local-card'])
  assert.equal(applied.project.foundations.spacing['spacing.content'], 24)
  assert.equal(applied.project.versions.old.properties.color.value, 'black')
  const replacement = Object.values(applied.project.versions).find(version => version.number === '1.1')
  assert.equal(replacement.entityId, 'local-card')
  assert.equal(replacement.properties.color.value, 'blue')
})

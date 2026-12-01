import { useId, useMemo, useRef, useState, type FormEvent, type Ref } from 'react'
import { addComponentAxis, changeComponentBinding, componentCellKey, componentCellLabel, componentCells, componentChecks,
  componentConsumers, componentParts, componentTypes, firstComponentCell, makeComponentVersion, openComponent, publishedBindingOptions,
  resolvedComponentBindings, selectedComponentVersion, type ComponentAxis, type ComponentCell, type ComponentEditorSettings,
  type ComponentType } from '../domain/component-editor.ts'
import { entityAreas } from '../domain/catalogue.ts'
import { compositionReactDownload } from '../domain/react-export.ts'
import type { PropertyValue } from '../domain/foundations.ts'
import type { ComponentVersion, Entity } from '../domain/project.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { TextArea, TextInput, SelectInput } from './form-fields.tsx'
import { Switch } from './switch.tsx'
import { readComponentDraft, writeComponentDraft, type ComponentWorkingDraft, type SaveWorkspace } from './preview-session.ts'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { downloadReact } from './download-file.ts'
import type { DocsDownload } from './docs-template.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import { appearanceLabels, ComponentBindingRow, ComponentChecksList, ComponentEditorRow, ComponentSpecimen, ComponentVersionField,
  EditorOptionGroup, EditorPanel, VariantMatrix, type FoundationRelease, type PreviewMode } from './component-editor-controls.tsx'
import { ComponentDocs, ComponentManualChecks, componentHistoryChanges } from './component-editor-details.tsx'
import './component-editor.css'

const tabs = ['Editor', 'Docs', 'Accessibility', 'Code', 'History'] as const
const groups = ['Bindings', 'Component', 'Documentation', 'Accessibility']
const criteria = [
  { label: '1.4.3 Contrast (minimum)', check: 'Label on fill' },
  { label: '1.4.11 Non-text contrast', check: 'Icon on fill' },
  { label: 'Boundary contrast', check: 'Boundary on surface' },
  { label: '2.4.7 Focus visible', check: 'Focus ring on surface' },
  { label: '2.5.8 Target size (minimum)', check: 'Target height' },
  { label: '2.1.1 Keyboard', check: 'Keyboard' },
  { label: '4.1.2 Name, role, value', check: 'Name, role, value' },
]
const axisLabel = { sizes: 'size', variants: 'variant', states: 'state' } as const
const suggestedStates = ['Hover', 'Pressed', 'Focus', 'Disabled']
const fallbackParts = { focus: 'outlineColor', shadow: 'boxShadow', border: 'borderColor' } as const

function itemLabel(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, letter => letter.toUpperCase())
}

function bindingKind(key: string, value: PropertyValue | undefined, version: ComponentVersion): PropertyValue['kind'] {
  if (value && value.kind !== 'text') return value.kind
  const style = Object.entries(version.structure.styles).find(([, property]) => property === key)?.[0]
  if (key === 'focus' || key === 'border' || key === 'iconColour' || style?.endsWith('Color') || style === 'color') return 'colours'
  if (key === 'shadow' || style === 'boxShadow') return 'elevation'
  if (style === 'borderRadius') return 'radii'
  if (style?.startsWith('padding') || style === 'gap') return 'spacing'
  if (style && /width|height/i.test(style)) return 'sizes'
  return 'text'
}

export function DetailedComponentEditor({ workspace, release, entity, view, section, onSave, titleRef, persistDraft }: {
  workspace: WorkspaceDraft; release: FoundationRelease; entity?: Entity; view: string | undefined; section: string | undefined
  onSave: SaveWorkspace; titleRef: Ref<HTMLHeadingElement>; persistDraft: boolean
}) {
  const key = entity?.id ?? 'new'
  const route = '#components/' + encodeURIComponent(key)
  const versions = Object.values(workspace.project.versions).filter((entry): entry is ComponentVersion =>
    entry?.kind === 'component' && entry.entityId === key).sort((a, b) => b.number.localeCompare(a.number, 'en', { numeric: true }))
  const [initial] = useState(() => makeComponentVersion(entity?.id ?? 'component-' + crypto.randomUUID(), entity?.name ?? 'New component'))
  const [selected, setSelected] = useState(versions[0]?.id ?? '')
  const saved = versions.find(version => version.id === selected) ?? versions[0] ?? initial
  const [draft, setDraft] = useState<ComponentWorkingDraft | undefined>(() => persistDraft ? readComponentDraft(workspace, key) : undefined)
  const [draftStored, setDraftStored] = useState(true)
  const version = draft?.version ?? saved
  const name = draft?.name ?? entity?.name ?? 'New component'
  const settings = openComponent(version)
  const [selection, setSelection] = useState<ComponentCell>(() => firstComponentCell(settings))
  const cell = componentCells(settings).find(item => componentCellKey(item) === componentCellKey(selection)) ?? firstComponentCell(settings)
  const [mode, setMode] = useState<PreviewMode>('light')
  const [measure, setMeasure] = useState(false)
  const [zoom, setZoom] = useState('100%')
  const [partKey, setPartKey] = useState('container')
  const [bindingKey, setBindingKey] = useState<string>()
  const [scope, setScope] = useState<'cell' | 'states' | 'variants'>('cell')
  const [criterion, setCriterion] = useState(criteria[0]!.check)
  const [modal, setModal] = useState<{ kind: 'axis'; axis: ComponentAxis } | { kind: 'property' | 'part' | 'warning' }
    | { kind: 'publish' | 'restore' | 'switch'; version: ComponentVersion } | { kind: 'type'; type: ComponentType }>()
  const [notice, setNotice] = useState('')
  const [dialogError, setDialogError] = useState('')
  const panelId = useId()
  const docsDownload = useRef<DocsDownload>(null)
  const tab = tabs.find(tab => tab.toLowerCase() === view) ?? 'Editor'
  const tabId = tab.toLowerCase()
  const part = settings.parts.find(item => item.id === partKey) ?? settings.parts[0]!
  const current = selectedComponentVersion(version, cell)
  const values = resolvedComponentBindings(current, release.project.foundations, release.bindings, mode)
  const checks = useMemo(() => new Map(componentCells(openComponent(version)).map(item =>
    [componentCellKey(item), componentChecks(version, item, release.project.foundations, release.bindings)])), [version, release])
  const selectedChecks = checks.get(componentCellKey(cell)) ?? []
  const failure = [...checks.values()].flat().find(check => check.result === 'fail')
  const warning = selectedChecks.find(check => check.result === 'warning' && check.signature)
  const consumers = useMemo(() => componentConsumers(workspace.project, version.entityId), [workspace.project, version.entityId])
  const dirty = Boolean(draft)
  const published = versions.filter(item => item.publishedAt).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!))
  const versionRows: HistoryVersion[] = versions.map(item => ({ id: item.id, label: 'v' + item.number,
    status: item.publishedAt ? 'Published' : 'Saved', current: item === published[0],
    ...(item.savedAt ? { date: formatHistoryDate(item.publishedAt ?? item.savedAt) } : {}) }))
  if (dirty) versionRows.unshift({ id: 'draft', label: 'Working draft', status: 'Unsaved' })
  const download = useMemo(() => {
    try {
      const candidate = selectedComponentVersion(version, cell)
      const id = candidate.id || 'component-preview'
      return compositionReactDownload({ ...release.project, entities: { ...release.project.entities,
        [candidate.entityId]: { id: candidate.entityId, name, kind: 'component' } },
        versions: { ...release.project.versions, [id]: { ...candidate, id } } },
      { ...candidate, id }, { id: candidate.entityId, name, kind: 'component' }, release.bindings, release.darkElevation)
    } catch { return undefined }
  }, [version, cell, release, name])

  function update(next: ComponentWorkingDraft | undefined) {
    setDraft(next)
    if (persistDraft) setDraftStored(writeComponentDraft(workspace, key, next))
    setNotice('')
  }
  function revise(next: ComponentVersion) { update({ version: next, name }) }
  function reviseSettings(next: ComponentEditorSettings) { revise({ ...version, editor: next }) }
  function bind(property: string, value: PropertyValue) {
    const field = fallbackParts[property as keyof typeof fallbackParts]
    const base = field && !version.structure.styles[field]
      ? { ...version, structure: { ...version.structure, styles: { ...version.structure.styles, [field]: property } },
        properties: { ...version.properties, [property]: { kind: 'text' as const, value: '' } } } : version
    revise(changeComponentBinding(base, cell, property, value, scope))
  }
  function save() {
    if ((!dirty && versions.length) || !name.trim() || failure) return
    const competing = Object.values(workspace.project.entities).some(item =>
      item?.kind === 'component' && item.id !== version.entityId && item.name.toLowerCase() === name.trim().toLowerCase())
    if (competing) { setNotice('A component with this name already exists.'); return }
    const { publishedAt: _published, ...working } = version
    const newest = versions[0]?.number.split('.').map(Number)
    const number = newest ? (newest[0] || 1) + '.' + ((newest[1] || 0) + 1) : '1.0'
    const next = { ...working, id: crypto.randomUUID(), number, savedAt: new Date().toISOString() }
    const record: Entity = { ...entity, id: next.entityId, name: name.trim(), kind: 'component' }
    if (onSave({ ...workspace, project: { ...workspace.project, entities: { ...workspace.project.entities, [record.id]: record },
      versions: { ...workspace.project.versions, [next.id]: next } } }, 'Component version saved')) {
      update(undefined)
      setSelected(next.id)
      if (key === 'new') window.location.hash = 'components/' + encodeURIComponent(record.id)
    }
  }
  function open(next: typeof modal) { setDialogError(''); setModal(next) }
  function selectVersion(next: ComponentVersion) {
    setSelected(next.id)
    setSelection(firstComponentCell(openComponent(next)))
    setBindingKey(undefined)
    update(undefined)
  }
  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!modal) return
    const data = new FormData(event.currentTarget)
    const label = String(data.get('label') ?? '').trim()
    if (modal.kind === 'axis') {
      const next = addComponentAxis(version, cell, modal.axis, label)
      if (next === version) { setDialogError('Enter a unique name.'); return }
      revise(next)
      setSelection({ ...cell, [axisLabel[modal.axis]]: label })
    } else if (modal.kind === 'part') {
      if (!label || settings.parts.some(part => part.label.toLowerCase() === label.toLowerCase())) { setDialogError('Enter a unique part name.'); return }
      const id = 'part-' + crypto.randomUUID()
      reviseSettings({ ...settings, parts: [...settings.parts, { id, label, properties: [] }] })
      setPartKey(id)
    } else if (modal.kind === 'property') {
      if (!label || Object.hasOwn(version.properties, label)) { setDialogError('Enter a unique property name.'); return }
      const kind = String(data.get('kind')) as 'text' | 'boolean' | 'choice' | 'icon'
      const options = String(data.get('options') ?? '').split(',').map(value => value.trim()).filter(Boolean)
      if (kind === 'choice' && !options.length) { setDialogError('Enter at least one option.'); return }
      revise({ ...version, editor: { ...settings, custom: [...(settings.custom ?? []), { name: label, kind, options }],
        parts: settings.parts.map(item => item === part ? { ...item, properties: [...item.properties, label] } : item) },
      properties: { ...version.properties, [label]: { kind: 'text', value: kind === 'boolean' ? 'false' : options[0] ?? '' } } })
    } else if (modal.kind === 'warning' && warning?.signature) {
      if (!label) { setDialogError('Enter a reason for accepting this warning.'); return }
      reviseSettings({ ...settings, accepted: { ...settings.accepted, [warning.id]: { signature: warning.signature, reason: label } } })
    } else if (modal.kind === 'switch') selectVersion(modal.version)
    else if (modal.kind === 'restore') {
      setSelection(firstComponentCell(openComponent(modal.version)))
      revise(modal.version)
    } else if (modal.kind === 'publish') {
      const issue = componentCells(openComponent(modal.version)).flatMap(cell =>
        componentChecks(modal.version, cell, release.project.foundations, release.bindings)).find(check => check.result === 'fail')
      if (issue) { setDialogError(issue.label + ': ' + issue.value); return }
      const next = { ...modal.version, publishedAt: new Date().toISOString() }
      if (!onSave({ ...workspace, project: { ...workspace.project, versions: { ...workspace.project.versions, [next.id]: next } } },
        'Component version published')) return
    } else if (modal.kind === 'type') {
      const template = makeComponentVersion(version.entityId, name, modal.type)
      const next = { ...version, structure: { ...version.structure, element: template.structure.element } }
      const parts = componentParts(modal.type, next).map(item => {
        const prior = settings.parts.find(part => part.id === item.id)
        return prior ? { ...prior, ...item, properties: [...new Set([...item.properties, ...prior.properties])] } : item
      })
      revise({ ...next, editor: { ...settings, type: modal.type, parts: [...parts, ...settings.parts.filter(part => !parts.some(item => item.id === part.id))] } })
    }
    setModal(undefined)
  }
  const editBinding = (property: string) => {
    const value = current.properties[property]
    const kind = bindingKind(property, value, version)
    const options = publishedBindingOptions(kind, release.project.foundations, release.bindings)
    const custom = settings.custom?.find(item => item.name === property)
    const raw = value?.kind === 'text'
    const resource = !['text', 'elevation'].includes(kind) && options.length > 0
    return <div className="component-binding-editor">
      {kind !== 'text' && options.length > 0 && <SelectInput label="Published token" value={raw ? '' : value?.token ?? ''}
        onChange={event => {
          const token = event.currentTarget.value
          if (token) bind(property, { kind, token } as PropertyValue)
          else bind(property, { kind: 'text', value: String(values[property] ?? '') })
        }}>
        <option value="">Raw value</option>
        {!raw && value && !options.some(([id]) => id === value.token) && <option value={value.token}>{tokenPath(value.token)} (unavailable)</option>}
        {options.map(([id, value]) => <option key={id} value={id}>{tokenPath(id)} · {String(value)}</option>)}
      </SelectInput>}
      {(raw || !value || !options.length) && (custom?.kind === 'boolean' || property === 'showIcon' ?
        <Switch label="Show icon" checked={values[property] === 'true'} onChange={next => bind(property, { kind: 'text', value: String(next) })} />
        : custom?.kind === 'choice' || custom?.kind === 'icon' || property === 'icon'
          ? <SelectInput label={itemLabel(property)} value={String(values[property] ?? '')} onChange={event =>
            bind(property, { kind: 'text', value: event.currentTarget.value })}>
            <option value="">Default</option>
            {(custom?.kind === 'choice' ? custom.options ?? [] : Object.keys(release.project.foundations.icons ?? {}))
              .map(option => <option key={option}>{option}</option>)}
          </SelectInput>
          : <TextInput label={resource || kind !== 'text' ? 'Raw value' : itemLabel(property)} error={undefined}
            value={raw ? value.value : ''} onChange={event => bind(property, { kind: 'text', value: event.currentTarget.value })} />)}
      <SelectInput label="Apply changes to" value={scope} onChange={event => setScope(event.currentTarget.value as typeof scope)}>
        <option value="cell">Selected cell</option><option value="states">All states in this variant</option><option value="variants">All variants in this state</option>
      </SelectInput>
    </div>
  }

  const usedBy = <><h3>Used by</h3>{consumers.length ? <ul className="component-dependencies">{consumers.map(item =>
    <li key={item.id}><a href={'#' + entityAreas[item.kind] + '/' + encodeURIComponent(item.id)}>{item.name}</a> · {item.kind}</li>)}</ul>
    : <p className="component-note">No patterns or layouts reference this component yet.</p>}</>
  const modeOptions = <EditorOptionGroup label="Appearance" options={['light', 'dark']} labels={appearanceLabels} value={mode} onChange={setMode} />
  const selectedTitle = componentCellLabel(cell)
  const inspector = <EditorPanel title={part.label} badge={selectedTitle} className="component-inspector">
    <p className="component-note">Bindings for the selected part in {appearanceLabels[mode]}.</p>
    <EditorOptionGroup label="Part status" options={['provided', 'na']} labels={{ provided: 'Provided', na: 'Not applicable' }}
      value={part.status ?? 'provided'} onChange={status => reviseSettings({ ...settings, parts: settings.parts.map(item => item === part ? { ...item, status } : item) })} />
    {part.status === 'na' && part.required && <TextInput label="Reason" error={!part.reason?.trim() ? 'A reason is required.' : undefined}
      value={part.reason ?? ''} onChange={event => {
        const reason = event.currentTarget.value
        reviseSettings({ ...settings, parts: settings.parts.map(item => item === part ? { ...item, reason } : item) })
      }} />}
    {part.status !== 'na' && <>
      {part.id === 'icon' && <EditorOptionGroup label="Icon position" options={['Leading', 'Trailing', 'Both']}
        value={settings.iconPosition ?? 'Leading'} onChange={iconPosition => reviseSettings({ ...settings, iconPosition })} />}
      <h3>Bindings</h3>
      {part.properties.length ? part.properties.map(property => {
        const value = current.properties[property]
        return <div key={property}><ComponentBindingRow title={itemLabel(property)}
          token={value?.kind === 'text' ? 'Raw' : value ? tokenPath(value.token) : 'Unbound'} value={values[property]} open={bindingKey === property}
          onClick={() => { setBindingKey(bindingKey === property ? undefined : property); setScope('cell') }} />
          {bindingKey === property && editBinding(property)}</div>
      }) : <p className="component-note">Add a property to bind it to this part.</p>}
    </>}
    <h3>Checks</h3><ComponentChecksList checks={selectedChecks} />
    {usedBy}
    <h3>Versions</h3><p className="component-note">Saving creates a draft version. Publish a saved version from History.</p>
    <a href={route + '/history'}>Compare in History</a>
  </EditorPanel>

  return <>
    <PageHeader title={name.trim() || 'New component'} id="workspace-home" titleRef={titleRef}
      ancestors={[{ label: 'Components', href: '#components' }]}
      description={tab === 'Docs' ? 'Write and review documentation for this component.'
        : tab === 'Accessibility' ? 'Check variants in Light and Dark and record manual accessibility reviews.'
        : tab === 'Code' ? 'Review the React export for the selected variant.'
        : tab === 'History' ? 'Compare, restore and publish saved component versions.'
        : 'Edit properties, anatomy and token bindings for each variant and state.'}
      status={dirty || !versions.length ? <SaveStatus state="unsaved" draftStored={persistDraft && dirty ? draftStored : undefined} />
        : <SaveStatus state="saved" />}
      control={<div className="component-version-field"><ComponentVersionField versions={versions} selected={saved.id} onSelect={id => {
        const next = versions.find(item => item.id === id)
        if (!next) return
        if (dirty) open({ kind: 'switch', version: next })
        else selectVersion(next)
      }} /></div>}
      editable={{
        discard: { disabled: !dirty, disabledReason: 'There are no unsaved changes.', onClick: () => update(undefined) },
        download: tab === 'Docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !download, disabledReason: 'Resolve missing Foundation tokens before exporting.',
            onClick: () => { if (download) downloadReact(download) } },
        save: { label: 'Save version', onClick: save, disabled: Boolean(failure || !name.trim() || (versions.length && !dirty)),
          disabledReason: failure ? failure.label + ': ' + failure.value : !name.trim() ? 'Enter a component name.' : 'There are no unsaved changes.' },
      }} tabs={{ active: tabId, panelId, items: tabs.map(label => ({ label, id: label.toLowerCase(), href: route + '/' + label.toLowerCase() })), label: 'Component views' }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + tabId} tabIndex={0}>
      {(notice || failure) && <p className="elevation-blocker" role="status">{notice || 'Save blocked. ' + failure!.label + ': ' + failure!.value}</p>}
      {tab === 'Editor' && <div className="detailed-component-layout">
        <div className="component-editor-column">
          <EditorPanel title={versions.length ? 'Properties' : 'Setup'} badge={3 + Object.keys(current.properties).length}>
            <TextInput label="Component name" value={name} error={undefined} onChange={event => update({ name: event.currentTarget.value, version })} />
            {entity?.figmaDraft && <a href={entity.figmaDraft.url} target="_blank" rel="noreferrer">Open source in Figma</a>}
            <SelectInput label="Component type" value={settings.type} onChange={event => open({ kind: 'type', type: event.currentTarget.value as ComponentType })}>
              {componentTypes.map(type => <option key={type}>{type}</option>)}
            </SelectInput>
            {(['variants', 'sizes', 'states'] as const).map(axis => <ComponentEditorRow key={axis} title={itemLabel(axisLabel[axis])}
              badge="Variant" detail={settings[axis].join(' · ')} selected={false} onSelect={() => open({ kind: 'axis', axis })} />)}
            {Object.entries(current.properties).filter(([id]) => current.properties[id]?.kind === 'text' &&
              (id === current.structure.content || settings.custom?.some(item => item.name === id))).map(([id, value]) =>
              <ComponentEditorRow key={id} title={itemLabel(id)} detail={value.kind === 'text' ? value.value : undefined}
                badge="Property" selected={bindingKey === id} onSelect={() => {
                  setPartKey(settings.parts.find(item => item.properties.includes(id))?.id ?? 'label')
                  setBindingKey(id)
                }} />)}
            {['showIcon', 'icon'].map(id => <ComponentEditorRow key={id} title={itemLabel(id)}
              detail={String(values[id] ?? (id === 'showIcon' ? 'false' : 'Default'))} badge={id === 'icon' ? 'Instance' : 'Boolean'}
              selected={bindingKey === id} onSelect={() => { setPartKey('icon'); setBindingKey(id) }} />)}
            <button type="button" className="doc-add" onClick={() => open({ kind: 'property' })}>+ Add property</button>
          </EditorPanel>
          <EditorPanel title="Anatomy" badge={settings.parts.length + ' parts'}>
            {settings.parts.map(item => <ComponentEditorRow key={item.id} title={item.label} part={item.id}
              detail={item.status === 'na' ? 'Not applicable' : item.properties.filter(property => current.properties[property]).length + ' bindings'}
              selected={part.id === item.id} onSelect={() => { setPartKey(item.id); setBindingKey(undefined) }} />)}
            <button type="button" className="doc-add" onClick={() => open({ kind: 'part' })}>+ Add custom part</button>
          </EditorPanel>
        </div>
        <div className="component-editor-column">
          <EditorPanel title="Canvas" className="component-canvas-panel">
            <div className="component-canvas-controls">{modeOptions}<div className="component-canvas-actions">
              <Switch label="Measure" checked={measure} onChange={setMeasure} />
              <SelectInput label="Zoom" value={zoom} onChange={event => setZoom(event.currentTarget.value)}>
                {['75%', '100%', '125%', '150%'].map(value => <option key={value}>{value}</option>)}
              </SelectInput></div></div>
            <div className="component-canvas" data-mode={mode}>
              <div className="component-canvas-specimen" style={{ scale: Number.parseInt(zoom, 10) / 100 }}>
                {measure && <div className="component-measurements">{Object.entries(current.structure.styles)
                  .filter(([style]) => /padding|radius|height|gap/i.test(style)).map(([style, property]) => {
                    const value = current.properties[property]
                    return <code key={style}>{values[property] ?? '—'} · {value && (value.kind === 'text' ? itemLabel(style) : tokenPath(value.token))}</code>
                  })}</div>}
                <ComponentSpecimen version={version} cell={cell} release={release} mode={mode} />
              </div>
            </div>
            <p className="component-note">{selectedTitle} · {appearanceLabels[mode]}</p>
          </EditorPanel>
          <VariantMatrix title="Variants × states" {...{ version, cell, release, mode, checks }} onSelect={setSelection}
            onAdd={axis => open({ kind: 'axis', axis })} />
        </div>
        {inspector}
      </div>}
      {tab === 'Docs' && <ComponentDocs {...{ name, version, route, section, release, checks }} downloadRef={docsDownload}
        onChange={documentation => reviseSettings({ ...settings, documentation })} />}
      {tab === 'Accessibility' && <div className="detailed-component-layout">
        <div className="component-editor-column"><EditorPanel title="Criteria" badge="WCAG 2.2 AA">
          {criteria.map(item => <ComponentEditorRow key={item.check} title={item.label} detail={item.check}
            selected={criterion === item.check} onSelect={() => setCriterion(item.check)} />)}
        </EditorPanel>
          <ComponentManualChecks version={version} onRecord={(name, result) => reviseSettings({ ...settings,
            manual: { ...settings.manual, [name]: { result, at: new Date().toISOString(), by: workspace.madeBy || 'Navigator Admin' } } })} />
        </div>
        <div className="component-editor-column"><EditorPanel title="Appearance">{modeOptions}</EditorPanel>
          <VariantMatrix title={criteria.find(item => item.check === criterion)?.label ?? criterion}
            {...{ version, cell, release, mode, checks, criterion }} onSelect={setSelection} /></div>
        <EditorPanel title={selectedTitle}><h3>Checks</h3><ComponentChecksList checks={selectedChecks} />
          <a className="onboarding-button" href={route + '/editor'}>Open in Editor</a>
          {warning && <button type="button" className="onboarding-button" onClick={() => open({ kind: 'warning' })}>Accept with a reason</button>}
        </EditorPanel>
      </div>}
      {tab === 'Code' && <EditorPanel title="React" badge={selectedTitle}>
        {download ? <pre className="component-code"><code>{download.source}</code></pre> : <p>Publish the Foundation tokens used by this variant to generate its code.</p>}
      </EditorPanel>}
      {tab === 'History' && <VersionHistory versions={versionRows} groups={groups} preferDraft publishedIds={published.map(item => item.id)}
        getChanges={(from, to) => {
          const target = to === 'draft' ? version : versions.find(item => item.id === to)
          return target ? componentHistoryChanges(versions.find(item => item.id === from), target, route) : []
        }} onRestoreVersion={id => { const version = versions.find(item => item.id === id); if (version) open({ kind: 'restore', version }) }}
        onPublish={id => { const version = versions.find(item => item.id === id && !item.publishedAt); if (version) open({ kind: 'publish', version }) }} />}
    </div>
    {modal && <TypographyDialog title={modal.kind === 'axis' ? 'Add ' + axisLabel[modal.axis] : modal.kind === 'warning' ? 'Accept this warning?'
      : modal.kind === 'switch' ? 'Switch versions?' : modal.kind === 'restore' ? 'Restore as draft?' : modal.kind === 'property' ? 'Add property'
      : modal.kind === 'part' ? 'Add custom part' : modal.kind === 'type' ? 'Change to ' + modal.type + '?' : 'Publish component version?'}
      description={modal.kind === 'axis' ? 'The new cells will copy the selected cell.' : modal.kind === 'switch' || modal.kind === 'restore'
        ? 'This replaces the current working draft.' : modal.kind === 'type' ? 'Your existing parts and bindings will be kept.' : modal.kind === 'publish'
          ? 'The published version is available in the Library. Existing references stay pinned to their selected version.' : ''}
      onClose={() => setModal(undefined)}>
      <form className="reuse-editor" onSubmit={confirm}>
        {(modal.kind === 'axis' || modal.kind === 'property' || modal.kind === 'part' || modal.kind === 'warning') &&
          <TextInput name="label" label={modal.kind === 'warning' ? 'Reason' : 'Name'} error={dialogError || undefined} required
            {...(modal.kind === 'axis' && modal.axis === 'states' ? { list: panelId + '-suggestions' } : {})} autoFocus />}
        {modal.kind === 'axis' && modal.axis === 'states' && <datalist id={panelId + '-suggestions'}>{suggestedStates
          .filter(state => !settings.states.includes(state)).map(state => <option key={state} value={state} />)}</datalist>}
        {modal.kind === 'property' && <><SelectInput label="Property type" name="kind">
          <option value="text">Text</option><option value="boolean">Boolean</option><option value="choice">Variant choice</option><option value="icon">Icon</option>
        </SelectInput><TextInput label="Options for a choice" name="options" helper="Separate values with commas." error={undefined} /></>}
        {dialogError && modal.kind === 'publish' && <p role="alert">{dialogError}</p>}
        <footer className="type-dialog-actions"><button type="button" className="onboarding-button" onClick={() => setModal(undefined)}>Cancel</button>
          <button className="onboarding-button" data-primary="true" type="submit">{modal.kind === 'publish' ? 'Publish' : modal.kind === 'warning'
            ? 'Accept' : modal.kind === 'restore' ? 'Restore' : modal.kind === 'type' || modal.kind === 'switch' ? 'Continue' : 'Add'}</button></footer>
      </form>
    </TypographyDialog>}
  </>
}

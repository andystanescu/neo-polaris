import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent, type Ref } from 'react'
import { addComponentAxis, changeComponentBinding, changeComponentCellDetails, componentCellKey, componentCellLabel, componentCells, componentChecks,
  componentConsumers, componentParts, componentTypes, firstComponentCell, makeComponentVersion, openComponent, publishedBindingOptions,
  removeComponentAxis, renameComponentAxis, resolvedComponentBindings, selectedComponentVersion,
  type ComponentAxis, type ComponentCell, type ComponentCellDetails, type ComponentCheck, type ComponentEditorSettings,
  type ComponentType } from '../domain/component-editor.ts'
import { entityAreas } from '../domain/catalogue.ts'
import { compositionReactDownload } from '../domain/react-export.ts'
import { describeTypography, type PropertyValue } from '../domain/foundations.ts'
import { buttonBindingRule, buttonColourOptions, buttonFields, isButtonContract } from '../domain/button-contract.ts'
import type { ComponentVersion, Entity } from '../domain/project.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { NumberInput, SelectControl, TextArea, TextInput, SelectInput } from './form-fields.tsx'
import { IconButton } from './icon-button.tsx'
import pencil from './assets/icon-pencil.svg'
import selectLayers from './assets/select-layers.svg'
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

const tabs = ['Editor', 'Docs', 'Accessibility', 'Code', 'History'] as const
const componentTypeDescriptions: Record<ComponentType, string> = {
  Button: 'Triggers an action',
  'Text Input': 'Lets people enter text',
  Switch: 'Turns a setting on or off',
  'List Item': 'Displays an entry in a list',
  Tag: 'Labels or categorises an item',
}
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
  const [showFocus, setShowFocus] = useState(false)
  const [zoom, setZoom] = useState('100%')
  const [expandedPartKey, setExpandedPartKey] = useState<string>()
  const [bindingKey, setBindingKey] = useState<string>()
  const [fixTarget, setFixTarget] = useState<NonNullable<ComponentCheck['fix']>>()
  const inlineSettings = useRef<HTMLDivElement>(null)
  const [criterion, setCriterion] = useState(criteria[0]!.check)
  const [modal, setModal] = useState<{ kind: 'axis'; axis: ComponentAxis } | { kind: 'property' | 'part' | 'warning' }
    | { kind: 'removeAxis' | 'renameAxis'; axis: ComponentAxis; value: string }
    | { kind: 'renameComponent' }
    | { kind: 'publish' | 'restore' | 'switch'; version: ComponentVersion } | { kind: 'type'; type: ComponentType }>()
  const [notice, setNotice] = useState('')
  const [dialogError, setDialogError] = useState('')
  const panelId = useId()
  const docsDownload = useRef<DocsDownload>(null)
  const tab = tabs.find(tab => tab.toLowerCase() === view) ?? 'Editor'
  const tabId = tab.toLowerCase()
  useEffect(() => {
    if (!fixTarget || tab !== 'Editor' || !inlineSettings.current) return
    const settings = inlineSettings.current
    const field = fixTarget.reason ? settings.querySelector('[data-fix-reason]')
      : fixTarget.property ? settings.querySelector('[data-binding-editor="' + CSS.escape(fixTarget.property) + '"]') : null
    const control = field?.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [role="switch"]')
      ?? (field ? settings.querySelector<HTMLElement>('[aria-expanded="true"]') : null)
      ?? settings.querySelector<HTMLElement>('.doc-add, [role="group"] button')
    if (control) {
      control.scrollIntoView({ block: 'nearest' })
      control.focus({ preventScroll: true })
    }
    setFixTarget(undefined)
  }, [fixTarget, tab])
  const current = selectedComponentVersion(version, cell)
  const cellSettings = openComponent(current)
  const part = cellSettings.parts.find(item => item.id === expandedPartKey) ?? cellSettings.parts[0]!
  const button = isButtonContract(current) ? buttonFields(current) : undefined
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
  function reviseCellDetails(next: ComponentCellDetails) { revise(changeComponentCellDetails(version, cell, next)) }
  function selectCell(next: ComponentCell) {
    if (componentCellKey(next) !== componentCellKey(cell)) setBindingKey(undefined)
    setSelection(next)
  }
  function openCheckFix(target: NonNullable<ComponentCheck['fix']>) {
    setExpandedPartKey(target.partId)
    setBindingKey(target.property)
    if (target.mode) setMode(target.mode)
    setFixTarget({ ...target })
    if (tab !== 'Editor') window.location.hash = route + '/editor'
  }
  function bind(property: string, value: PropertyValue) {
    const field = !button && fallbackParts[property as keyof typeof fallbackParts]
    const base = field && !version.structure.styles[field]
      ? { ...version, structure: { ...version.structure, styles: { ...version.structure.styles, [field]: property } },
        properties: { ...version.properties, [property]: { kind: 'text' as const, value: '' } } } : version
    revise(changeComponentBinding(base, cell, property, value))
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
      selectCell({ ...cell, [axisLabel[modal.axis]]: label })
    } else if (modal.kind === 'renameAxis') {
      if (label !== modal.value) {
        const next = renameComponentAxis(version, modal.axis, modal.value, label)
        if (next === version) { setDialogError('Enter a unique name.'); return }
        const field = axisLabel[modal.axis]
        if (cell[field] === modal.value) setSelection({ ...cell, [field]: label })
        revise(next)
      }
    } else if (modal.kind === 'renameComponent') {
      if (!label) { setDialogError('Enter a component name.'); return }
      if (label !== name) update({ name: label, version })
    } else if (modal.kind === 'removeAxis') {
      const next = removeComponentAxis(version, modal.axis, modal.value)
      if (next === version) return
      const field = axisLabel[modal.axis]
      if (cell[field] === modal.value) {
        const remaining = openComponent(next)[modal.axis]
        const index = Math.min(settings[modal.axis].indexOf(modal.value), remaining.length - 1)
        selectCell({ ...cell, [field]: remaining[index]! })
      }
      revise(next)
    } else if (modal.kind === 'part') {
      if (!label || settings.parts.some(part => part.label.toLowerCase() === label.toLowerCase())) { setDialogError('Enter a unique part name.'); return }
      const id = 'part-' + crypto.randomUUID()
      reviseSettings({ ...settings, parts: [...settings.parts, { id, label, properties: [] }] })
      setExpandedPartKey(id)
      setBindingKey(undefined)
    } else if (modal.kind === 'property') {
      if (!label || Object.hasOwn(version.properties, label) || settings.parts.some(item => item.properties.includes(label))) {
        setDialogError('Enter a unique property name.'); return
      }
      const kind = String(data.get('kind')) as 'text' | 'boolean' | 'choice' | 'icon'
      const options = String(data.get('options') ?? '').split(',').map(value => value.trim()).filter(Boolean)
      if (kind === 'choice' && !options.length) { setDialogError('Enter at least one option.'); return }
      const next = { ...version, editor: { ...settings, custom: [...(settings.custom ?? []), { name: label, kind, options }],
        parts: settings.parts.map(item => item.id === part.id ? { ...item, properties: [...item.properties, label] } : item),
      } }
      revise(changeComponentBinding(next, cell, label, { kind: 'text', value: kind === 'boolean' ? 'false' : options[0] ?? '' }))
    } else if (modal.kind === 'warning' && warning?.signature) {
      if (!label) { setDialogError('Enter a reason for accepting this warning.'); return }
      reviseSettings({ ...settings, accepted: { ...settings.accepted, [warning.id]: { signature: warning.signature, reason: label } } })
    } else if (modal.kind === 'switch') selectVersion(modal.version)
    else if (modal.kind === 'restore') {
      selectCell(firstComponentCell(openComponent(modal.version)))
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
    const rule = button && buttonBindingRule(current, property)
    const kind = rule?.kind ?? bindingKind(property, value, version)
    const options = rule?.role ? buttonColourOptions(release.project.foundations, release.bindings, rule.role)
      : publishedBindingOptions(kind, release.project.foundations, release.bindings)
    const custom = settings.custom?.find(item => item.name === property)
    const raw = value?.kind === 'text'
    const resource = !['text', 'elevation'].includes(kind) && options.length > 0
    const tokenOnly = Boolean(rule?.role || (rule && ['typography', 'spacing', 'radii'].includes(rule.kind)))
    const numeric = button && [button.focusOffset, button.focusWidth, button.outlineWidth].includes(property)
    const offset = numeric && property === button.focusOffset
    const defaultMeasure = offset ? 0 : property === button?.focusWidth ? 2 : 1
    const amount = Number.parseFloat(String(values[property] ?? ''))
    const canPick = options.length > 0 || (tokenOnly && value && !raw)
    const fallbackValue = property === button?.padding ? '12px' : property === button?.radius ? '8px' : ''
    return <div className="component-binding-editor" data-binding-editor={property}>
      {kind !== 'text' && canPick && <SelectInput label={kind === 'typography' ? 'Published type style' : 'Published token'} value={raw ? '' : value?.token ?? ''}
        onChange={event => {
          const token = event.currentTarget.value
          if (token) bind(property, { kind, token } as PropertyValue)
          else bind(property, { kind: 'text', value: tokenOnly ? fallbackValue : String(values[property] ?? '') })
        }}>
        <option value="" disabled={Boolean(rule?.role)}>{rule?.role ? 'Choose a colour token' : tokenOnly ? 'Use default' : 'Raw value'}</option>
        {!raw && value && !options.some(([id]) => id === value.token) && <option value={value.token}>{tokenPath(value.token)} (current binding)</option>}
        {options.map(([id, value]) => <option key={id} value={id}>{tokenPath(id)} · {typeof value === 'object' ? describeTypography(value) : String(value)}</option>)}
      </SelectInput>}
      {tokenOnly && !options.length && <p className="component-note">Publish a matching Foundation token to bind this property.</p>}
      {numeric && <NumberInput label={rule?.label ?? itemLabel(property)} error={undefined} unit="px"
        value={Number.isFinite(amount) ? amount : defaultMeasure} {...(!offset ? { min: property === button.focusWidth ? 1 : 0 } : {})}
        {...(offset ? { helper: '0 sits on the edge. Negative values move inward and positive values move outward.' } : {})}
        onValueChange={next => { if (next !== undefined) bind(property, { kind: 'text', value: next + 'px' }) }} />}
      {!tokenOnly && !numeric && (raw || !value || !options.length) && (custom?.kind === 'boolean' || property === 'showIcon' ?
        <Switch label="Show icon" checked={values[property] === 'true'} onChange={next => bind(property, { kind: 'text', value: String(next) })} />
        : custom?.kind === 'choice' || custom?.kind === 'icon' || property === 'icon'
          ? <SelectInput label={itemLabel(property)} value={String(values[property] ?? '')} onChange={event =>
            bind(property, { kind: 'text', value: event.currentTarget.value })}>
            <option value="">{button && property === 'icon' ? 'Choose an icon' : 'Default'}</option>
            {button && property === 'icon' && values[property] && !Object.hasOwn(release.project.foundations.icons ?? {}, values[property]!) &&
              <option value={values[property]}>{values[property]} (unavailable)</option>}
            {(custom?.kind === 'choice' ? custom.options ?? [] : Object.keys(release.project.foundations.icons ?? {}))
              .map(option => <option key={option}>{option}</option>)}
          </SelectInput>
          : <TextInput label={resource || kind !== 'text' ? 'Raw value' : rule?.label ?? itemLabel(property)} error={undefined}
            value={raw ? value.value : ''} onChange={event => bind(property, { kind: 'text', value: event.currentTarget.value })} />)}
    </div>
  }

  const usedBy = <><h3>Used by</h3>{consumers.length ? <ul className="component-dependencies">{consumers.map(item =>
    <li key={item.id}><a href={'#' + entityAreas[item.kind] + '/' + encodeURIComponent(item.id)}>{item.name}</a> · {item.kind}</li>)}</ul>
    : <p className="component-note">No patterns or layouts reference this component yet.</p>}</>
  const modeOptions = <EditorOptionGroup label="Appearance" options={['light', 'dark']} labels={appearanceLabels} value={mode} onChange={setMode} />
  const selectedTitle = componentCellLabel(cell)
  const partSettings = <>
    <p className="component-note">Edits apply to {selectedTitle}. Previewing {appearanceLabels[mode]}.</p>
    <EditorOptionGroup label="Part status" options={['provided', 'na']}
      labels={button ? { provided: 'Enabled', na: 'Disabled' } : { provided: 'Provided', na: 'Not applicable' }}
      value={part.status ?? 'provided'} onChange={status => reviseCellDetails({ parts: { [part.id]: { status } } })} />
    {part.status === 'na' && part.required && <div data-fix-reason><TextInput label="Reason" error={!part.reason?.trim() ? 'A reason is required.' : undefined}
      value={part.reason ?? ''} onChange={event => reviseCellDetails({ parts: { [part.id]: { reason: event.currentTarget.value } } })} /></div>}
    {part.status !== 'na' && <>
      {part.id === 'icon' && <EditorOptionGroup label="Icon position" options={button ? ['Leading', 'Trailing'] : ['Leading', 'Trailing', 'Both']}
        {...(button ? { labels: { Leading: 'Before label', Trailing: 'After label' } } : {})}
        value={cellSettings.iconPosition ?? 'Leading'} onChange={iconPosition => reviseCellDetails({ iconPosition })} />}
      <h3>Bindings</h3>
      {part.properties.length ? part.properties.map(property => {
        const value = current.properties[property]
        const rule = button && buttonBindingRule(current, property)
        const defaultValue = property === button?.focusOffset ? '0px' : property === button?.focusWidth ? '2px'
          : property === button?.outlineWidth ? '1px' : property === button?.iconGap ? '8px' : undefined
        return <div key={property}><ComponentBindingRow title={rule?.label ?? itemLabel(property)}
          token={value?.kind === 'text' && value.value ? 'Raw' : value?.kind && value.kind !== 'text' ? tokenPath(value.token)
            : defaultValue ? 'Default' : 'Unbound'} value={values[property] || defaultValue} open={bindingKey === property}
          onClick={() => setBindingKey(bindingKey === property ? undefined : property)} />
          {bindingKey === property && editBinding(property)}</div>
      }) : <p className="component-note">Add a property to bind it to this part.</p>}
      <button type="button" className="doc-add" onClick={() => open({ kind: 'property' })}>+ Add property</button>
    </>}
  </>
  const checksPanel = <EditorPanel title="Checks" badge={selectedTitle} className="component-inspector">
    <ComponentChecksList checks={selectedChecks} onFix={openCheckFix} />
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
      control={<div className="component-version-field"><ComponentVersionField versions={versions} selected={saved.id} dirty={dirty}
        heading={name + ' versions'} historyHref={route + '/history'} onSelect={id => {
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
          <EditorPanel title={settings.type + ' contract'} badge={settings.parts.length + ' parts'}>
            {cellSettings.parts.map(item => {
              const expanded = expandedPartKey === item.id
              return <Fragment key={item.id}>
                <ComponentEditorRow title={item.label} part={item.id}
                  detail={item.status === 'na' ? 'Not applicable' : item.properties.filter(property => current.properties[property]).length + ' bindings'}
                  selected={expanded} expanded={expanded} onSelect={() => {
                    setExpandedPartKey(expanded ? undefined : item.id)
                    setBindingKey(undefined)
                  }} />
                {expanded && <div className="component-inline-settings" ref={inlineSettings}>{partSettings}</div>}
              </Fragment>
            })}
            <button type="button" className="doc-add" onClick={() => open({ kind: 'part' })}>+ Add custom part</button>
          </EditorPanel>
        </div>
        <div className="component-editor-column">
          <EditorPanel title={name.trim() || 'New component'} className="component-canvas-panel"
            titleAction={<IconButton variant="tertiary" label="Rename component" aria-haspopup="dialog"
              onClick={() => open({ kind: 'renameComponent' })}><img src={pencil} alt="" width={16} height={16} /></IconButton>}
            action={<SelectControl aria-label="Component type" leadingIcon={selectLayers} value={settings.type}
              onChange={event => open({ kind: 'type', type: event.currentTarget.value as ComponentType })}>
              {componentTypes.map(type => <option key={type} data-description={componentTypeDescriptions[type]}>{type}</option>)}
            </SelectControl>}>
            <div className="component-canvas-controls">{modeOptions}<div className="component-canvas-actions">
              <Switch label="Measure" checked={measure} onChange={setMeasure} />
              {button && <Switch label="Show focus" checked={showFocus} onChange={setShowFocus} />}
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
                <ComponentSpecimen version={version} cell={cell} release={release} mode={mode} showFocus={showFocus} />
              </div>
            </div>
            <p className="component-note">{selectedTitle} · {appearanceLabels[mode]}</p>
            {entity?.figmaDraft && <a href={entity.figmaDraft.url} target="_blank" rel="noreferrer">Open source in Figma</a>}
          </EditorPanel>
          <VariantMatrix title="Variants & States" {...{ version, cell, release, mode, checks }} onSelect={selectCell}
            onAdd={axis => open({ kind: 'axis', axis })} onRename={(axis, value) => open({ kind: 'renameAxis', axis, value })}
            onRemove={(axis, value) => open({ kind: 'removeAxis', axis, value })} />
        </div>
        {checksPanel}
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
            {...{ version, cell, release, mode, checks, criterion }} onSelect={selectCell} /></div>
        <EditorPanel title={selectedTitle}><h3>Checks</h3><ComponentChecksList checks={selectedChecks} onFix={openCheckFix} />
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
    {modal && <TypographyDialog title={modal.kind === 'axis' ? 'Add ' + axisLabel[modal.axis]
      : modal.kind === 'renameAxis' ? 'Rename ' + axisLabel[modal.axis] : modal.kind === 'renameComponent' ? 'Rename component'
      : modal.kind === 'removeAxis' ? 'Remove ' + axisLabel[modal.axis] + ' “' + modal.value + '”?' : modal.kind === 'warning' ? 'Accept this warning?'
      : modal.kind === 'switch' ? 'Switch versions?' : modal.kind === 'restore' ? 'Restore as draft?' : modal.kind === 'property' ? 'Add property'
      : modal.kind === 'part' ? 'Add custom part' : modal.kind === 'type' ? 'Change to ' + modal.type + '?' : 'Publish component version?'}
      description={modal.kind === 'axis' ? 'The new cells will copy the selected cell.'
        : modal.kind === 'removeAxis' ? 'This removes its cells and their edits from the working draft.'
        : modal.kind === 'switch' || modal.kind === 'restore'
        ? 'This replaces the current working draft.' : modal.kind === 'type' ? 'Your existing parts and bindings will be kept.' : modal.kind === 'publish'
          ? 'The published version is available in the Library. Existing references stay pinned to their selected version.' : ''}
      onClose={() => setModal(undefined)}>
      <form className="reuse-editor" onSubmit={confirm}>
        {(modal.kind === 'axis' || modal.kind === 'renameAxis' || modal.kind === 'renameComponent' ||
          modal.kind === 'property' || modal.kind === 'part' || modal.kind === 'warning') &&
          <TextInput name="label" label={modal.kind === 'warning' ? 'Reason' : 'Name'} error={dialogError || undefined} required
            defaultValue={modal.kind === 'renameAxis' ? modal.value : modal.kind === 'renameComponent' ? name : ''}
            {...(modal.kind === 'axis' && modal.axis === 'states' ? { list: panelId + '-suggestions' } : {})} autoFocus />}
        {modal.kind === 'axis' && modal.axis === 'states' && <datalist id={panelId + '-suggestions'}>{suggestedStates
          .filter(state => !settings.states.includes(state)).map(state => <option key={state} value={state} />)}</datalist>}
        {modal.kind === 'property' && <><SelectInput label="Property type" name="kind">
          <option value="text">Text</option><option value="boolean">Boolean</option><option value="choice">Variant choice</option><option value="icon">Icon</option>
        </SelectInput><TextInput label="Options for a choice" name="options" helper="Separate values with commas." error={undefined} /></>}
        {dialogError && modal.kind === 'publish' && <p role="alert">{dialogError}</p>}
        <footer className="type-dialog-actions"><button type="button" className="onboarding-button" onClick={() => setModal(undefined)}>Cancel</button>
          <button className="onboarding-button" data-primary="true" type="submit">{modal.kind === 'publish' ? 'Publish' : modal.kind === 'warning'
            ? 'Accept' : modal.kind === 'restore' ? 'Restore' : modal.kind === 'removeAxis' ? 'Remove'
              : modal.kind === 'renameAxis' || modal.kind === 'renameComponent' ? 'Rename'
                : modal.kind === 'type' || modal.kind === 'switch' ? 'Continue' : 'Add'}</button></footer>
      </form>
    </TypographyDialog>}
  </>
}

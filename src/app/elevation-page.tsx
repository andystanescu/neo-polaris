import { useMemo, useRef, useState, type Ref } from 'react'
import { entityAreas } from '../domain/catalogue.ts'
import { colourVersionLabel, type HistoryChange } from '../domain/colour-history.ts'
import { changedDocSections, docRequirements, docSectionRequirement, type Documentation } from '../domain/documentation.ts'
import { elevationChecks, elevationColours, elevationPath, elevationReactDownload, elevationSurfaceLabel, elevationUsers,
  elevationValues, missingElevationColour, openElevation, publishedElevation, shadowCss, shadowLayer, surfaceOptions, type ElevationEntry, type ElevationVersion } from '../domain/elevation.ts'
import { publishedFoundationState } from '../domain/foundation-publication.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { downloadReact } from './download-file.ts'
import { ElevationPreview, ShadowLayerEditor, type ElevationColours } from './elevation-components.tsx'
import { ElevationDocs } from './elevation-docs.tsx'
import type { DocsDownload } from './docs-template.tsx'
import { FilterTag } from './filter-tag.tsx'
import { NumberInput, SelectInput, TextInput } from './form-fields.tsx'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { PaletteList, PaletteOption, PalettePanel } from './palette-panel.tsx'
import { readElevationDraft, writeElevationDraft, type SaveWorkspace } from './preview-session.ts'
import { useToast } from './toast.tsx'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import plus from './assets/icon-plus.svg'
import './elevation.css'

const route = '#foundations/elevation'
const panelId = 'elevation-panel'
const tabs = [{ id: 'levels', label: 'Levels' }, { id: 'preview', label: 'Preview' },
  { id: 'docs', label: 'Docs' }, { id: 'history', label: 'History' }]
  .map(tab => ({ ...tab, href: route + '/' + tab.id }))
const groups = ['Levels', 'Effects', 'Documentation']
const emptyHistory: readonly ElevationVersion[] = []
const emptyDocumentation: Documentation = {}
type Mode = 'both' | 'light' | 'dark'
type ElevationSnapshot = { entries: readonly ElevationEntry[]; documentation?: Documentation }

function entryLabel(entry: ElevationEntry) {
  return entry.level === undefined ? entry.name : entry.level + ' ' + entry.name
}

function usageLabel(users: ReturnType<typeof elevationUsers>) {
  return (['component', 'pattern', 'layout'] as const).flatMap(kind => {
    const count = users.filter(user => user.kind === kind).length
    return count ? [count + ' ' + kind + (count === 1 ? '' : 's')] : []
  }).join(', ')
}

function AddShadowItem({ label, onClick, disabled = false }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button className="onboarding-button elevation-add" type="button" onClick={onClick} disabled={disabled}>
    <img src={plus} width="16" height="16" alt="" />{label}
  </button>
}

function LevelList({ entries, selected, colours, users, isNew, onSelect, onAdd }: {
  entries: readonly ElevationEntry[]; selected: string | undefined; colours: ElevationColours
  users: Readonly<Record<string, ReturnType<typeof elevationUsers>>>; isNew: (entry: ElevationEntry) => boolean
  onSelect: (id: string) => void; onAdd: (effect: boolean) => void
}) {
  const levels = entries.filter(entry => entry.level !== undefined).sort((a, b) => a.level! - b.level!)
  const effects = entries.filter(entry => entry.level === undefined)
  return <PalettePanel title="Levels" className="elevation-levels" action={<span className="setup-badge">{levels.length} levels</span>}>
    {() => <>
      {[levels, effects].map((list, index) => {
        const title = index === 0 ? 'Scale' : 'Effects'
        const heading = 'elevation-list-' + title.toLowerCase()
        const focus = list.find(entry => entry.id === selected)?.id ?? list[0]?.id
        return <div className="elevation-level-group" key={title}>
          <h3 id={heading}>{title}</h3>
          {list.length > 0 && <PaletteList labelledBy={heading} className="elevation-level-list">
            {list.map(entry => {
              const usage = usageLabel(users[entry.id] ?? [])
              const layers = entry.layers.length
              const detail = layers ? layers + (layers === 1 ? ' layer' : ' layers') : entry.original && entry.original !== 'none' ? 'Imported shadow' : 'No shadow · border only'
              const fresh = isNew(entry)
              const name = entryLabel(entry)
              return <PaletteOption key={entry.id} name={name} detail={detail + (usage ? ' · ' + usage : layers ? ' · Not used yet' : '')}
                selected={entry.id === selected} focused={entry.id === focus} onSelect={() => onSelect(entry.id)}
                accessibleBadge={fresh ? 'New' : undefined} badge={fresh && <span className="setup-badge elevation-new">New</span>}>
                <span className="elevation-tile" aria-hidden="true" style={{ boxShadow: shadowCss(entry, colours, 'light') }} />
              </PaletteOption>
            })}
          </PaletteList>}
          <AddShadowItem label={index === 0 ? 'Add level' : 'Add effect'} onClick={() => onAdd(index === 1)} />
        </div>
      })}
      <p className="elevation-note">Each level casts a stronger shadow than the one below it. Effects such as Brand glow sit outside the scale.</p>
    </>}
  </PalettePanel>
}

function LevelEditor({ entry, colours, users, onChange, onRemove }: {
  entry: ElevationEntry; colours: ElevationColours; users: ReturnType<typeof elevationUsers>
  onChange: (entry: ElevationEntry) => void; onRemove: () => void
}) {
  const isFlat = entry.level === 0
  const original = entry.original && entry.original !== 'none' && !entry.layers.length
  const layerCount = entry.layers.length
  const surfaces = surfaceOptions(colours)
  function setLayers(layers: readonly ElevationEntry['layers'][number][]) {
    const { original: _original, ...rest } = entry
    onChange({ ...rest, layers })
  }
  function move(from: number, to: number) {
    if (!Number.isInteger(from) || from === to || !entry.layers[from] || !entry.layers[to]) return
    const layers = [...entry.layers]
    const [moved] = layers.splice(from, 1)
    layers.splice(to, 0, moved!)
    setLayers(layers)
  }

  return <PalettePanel title={entry.level === undefined ? entry.name : 'Level ' + entry.level + ' · ' + entry.name}
    className="elevation-editor" action={isFlat ? undefined : <button type="button" className="history-text-button" onClick={onRemove}>
      Remove {entry.level === undefined ? 'effect' : 'level'}</button>}>
    {() => <div className="elevation-editor-body" data-search-target={encodeURIComponent(entry.id)} tabIndex={-1}>
      <p className="elevation-note">Token <code>{elevationPath(entry.id)}</code>. {users.length ? 'Used by ' + usageLabel(users) + '.' : 'No library references yet.'}</p>
      <div className="elevation-fields">
        <TextInput label="Name" value={entry.name} error={!entry.name.trim() ? 'Enter a name.' : undefined}
          onChange={event => onChange({ ...entry, name: event.currentTarget.value })} />
        <dl className="elevation-token"><dt>Token</dt><dd><code>{elevationPath(entry.id)}</code></dd></dl>
      </div>
      <div className="elevation-subhead"><div><h3>Shadow layers</h3>
        <p className="elevation-note">{isFlat && !layerCount ? 'No shadow · border only' : 'Painted top to bottom · ' + layerCount + (layerCount === 1 ? ' layer' : ' layers')}</p>
      </div>{!isFlat && <AddShadowItem label="Add layer" disabled={layerCount >= 3 || Boolean(original)}
        onClick={() => setLayers([...entry.layers, shadowLayer()])} />}</div>
      {original && <p className="elevation-note">This imported CSS is preserved as written. <code>{entry.original}</code></p>}
      {entry.layers.map((layer, index) => <ShadowLayerEditor key={index} layer={layer} index={index} colours={colours}
        removable={layerCount > 1 || isFlat} onMove={move} onDelete={() => setLayers(entry.layers.filter((_, i) => i !== index))}
        onChange={next => setLayers(entry.layers.map((item, i) => i === index ? next : item))} />)}
      <div><h3>Dark mode</h3><p className="elevation-note">A dark shadow can blend into the canvas. Set a surface colour to make the elevation visible.</p></div>
      <div className="elevation-fields elevation-dark-fields">
        <SelectInput label="Surface in dark" value={entry.darkSurface}
          onChange={event => onChange({ ...entry, darkSurface: event.currentTarget.value })}>
          <option value="">Use the default surface</option>
          {!Object.hasOwn(surfaces, entry.darkSurface) && entry.darkSurface && <option value={entry.darkSurface}>{elevationSurfaceLabel(entry.darkSurface)} (missing)</option>}
          {Object.keys(surfaces).map(id => <option key={id} value={id}>{elevationSurfaceLabel(id)}</option>)}
        </SelectInput>
        <NumberInput label="Shadow opacity" unit="×" min={0} step={0.1} value={entry.darkOpacity} error={undefined}
          onValueChange={darkOpacity => { if (darkOpacity !== undefined) onChange({ ...entry, darkOpacity }) }} />
      </div>
      <div><h3>Used by</h3>{users.length ? <ul className="elevation-used">{users.map(user => <li key={user.id}>
        <a className="setup-badge" href={'#' + entityAreas[user.kind] + '/' + encodeURIComponent(user.id)}>{user.name}</a>
      </li>)}</ul> : <p className="elevation-note">No components, patterns or layouts reference this token.</p>}</div>
    </div>}
  </PalettePanel>
}

function elevationChanges(from: ElevationSnapshot | undefined, to: ElevationSnapshot, colours: ElevationColours): HistoryChange[] {
  const before = new Map(from?.entries.map(entry => [entry.id, entry]))
  const after = new Map(to.entries.map(entry => [entry.id, entry]))
  function describe(entry: ElevationEntry | undefined) {
    return entry && { label: [entry.name, shadowCss(entry, colours, 'light'), entry.layers.length + ' layers',
      entry.darkSurface ? elevationSurfaceLabel(entry.darkSurface) : 'Default dark surface', 'Opacity ×' + entry.darkOpacity,
      ...entry.layers.flatMap((layer, index) => layer.hidden ? ['Layer ' + (index + 1) + ' hidden'] : [])].join('\n') }
  }
  const changes: HistoryChange[] = [...new Set([...before.keys(), ...after.keys()])].flatMap(id => {
    const old = before.get(id), next = after.get(id), entry = next ?? old
    if (!entry || JSON.stringify(old) === JSON.stringify(next)) return []
    return [{ id, group: groups[entry.level === undefined ? 1 : 0]!, title: elevationPath(id),
      href: route + '/levels/' + encodeURIComponent(id), openLabel: 'Open token',
      kind: !old ? 'added' : !next ? 'removed' : 'changed', before: describe(old), after: describe(next) }]
  })
  for (const { id, title } of changedDocSections(from?.documentation, to.documentation)) {
    function describeDoc(docs: Documentation | undefined) {
      return { label: [docRequirements[docSectionRequirement(id, docs)], docs?.reviewed?.[id] && 'Review recorded',
        [...(docs?.written?.[id] ?? []), ...(docs?.generatedEdits?.[id] ?? [])]
          .map(block => block.label + '\n' + block.body).join('\n\n')].filter(Boolean).join('\n') }
    }
    changes.push({ id: 'docs:' + id, group: 'Documentation', title, kind: 'changed', before: describeDoc(from?.documentation),
      after: describeDoc(to.documentation), href: route + '/docs/' + id, openLabel: 'Open documentation' })
  }
  return changes
}

type Pending = { action: 'remove'; entry: ElevationEntry } | { action: 'restore' | 'publish'; version: ElevationVersion; label: string }

export function ElevationPage({ workspace, view, section, titleRef, onSave, persistDraft }: {
  workspace: WorkspaceDraft; view: string | undefined; section: string | undefined; titleRef: Ref<HTMLHeadingElement>
  onSave: SaveWorkspace; persistDraft: boolean
}) {
  const { project } = workspace
  const history = workspace.elevationHistory ?? emptyHistory
  const published = publishedElevation(history)
  const live = published[0]
  const release = useMemo(() => publishedFoundationState(workspace), [workspace])
  const colours = useMemo(() => elevationColours(release.project.foundations, release.bindings), [release])
  const opened = useMemo(() => openElevation(project.foundations, history, live), [project.foundations, history, live])
  const saved = { entries: opened.saved, documentation: history[0]?.documentation ?? emptyDocumentation }
  const [draft, setDraft] = useState<ElevationSnapshot | undefined>(() => {
    const stored = persistDraft && readElevationDraft(workspace)
    if (stored) {
      const recovered = { entries: openElevation(project.foundations, history, live, stored).draft ?? saved.entries,
        documentation: stored.documentation ?? saved.documentation }
      if (JSON.stringify(recovered) !== JSON.stringify(saved)) return recovered
    }
  })
  const [draftStored, setDraftStored] = useState(true)
  const [justSaved, setJustSaved] = useState(false)
  const [selection, select] = useState<string>()
  const [mode, setMode] = useState<Mode>('both')
  const [pending, setPending] = useState<Pending>()
  const [message, setMessage] = useState('')
  const undo = useRef<number | null>(null)
  const docsDownload = useRef<DocsDownload>(null)
  const toast = useToast()
  const current = draft ?? saved
  const { entries } = current
  const tab = tabs.find(item => item.id === view)?.id ?? 'levels'
  const requested = entries.find(entry => encodeURIComponent(entry.id) === section)
  const selected = requested ?? entries.find(entry => entry.id === selection) ?? entries.find(entry => entry.level === 3) ?? entries[0]
  const users = useMemo(() => Object.fromEntries(entries.map(entry => [entry.id, elevationUsers(project, entry.id)])), [entries, project])
  const canSaveCurrent = saved.entries.length > 0 && JSON.stringify(saved.entries) !== JSON.stringify(history[0]?.entries)
  const dirty = Boolean(draft)
  const blocker = entryProblem(entries, colours, selected?.id)
  const versions: HistoryVersion[] = history.map((version, index) => ({
    id: version.savedAt, date: formatHistoryDate(version.publishedAt ?? version.savedAt), label: colourVersionLabel(index, history.length),
    status: version.publishedAt ? 'Published' : 'Saved', current: version === live,
  }))
  if (dirty) {
    if (!history.length) versions.push({ id: 'baseline', label: 'Starting values', status: 'Saved' })
    versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })
  }
  function snapshot(id: string | undefined) {
    if (id === 'baseline') return saved
    if (id === 'workspace') return draft
    return history.find(version => version.savedAt === id)
  }
  function update(next: ElevationSnapshot | undefined) {
    if (undo.current !== null) { toast.dismiss(undo.current); undo.current = null }
    const normalized = next && { entries: next.entries, documentation: next.documentation ?? emptyDocumentation }
    const working = JSON.stringify(normalized) === JSON.stringify(saved) ? undefined : normalized
    setDraft(working)
    setDraftStored(persistDraft && writeElevationDraft(workspace, working && { ...working, baseline: saved.entries }))
    setJustSaved(false)
    setMessage('')
  }
  function updateEntries(next: readonly ElevationEntry[]) {
    update({ ...current, entries: next })
  }
  function discard() {
    const previous = draft
    update(undefined)
    undo.current = toast.show({ tone: 'info', title: 'Elevation changes discarded', showTimer: true,
      action: { label: 'Undo', onClick: () => update(previous) } })
  }
  function pick(id: string) {
    select(id)
    if (section) window.location.hash = route + '/' + tab
  }
  function add(effect: boolean) {
    const highest = entries.filter(entry => entry.level !== undefined).sort((a, b) => b.level! - a.level!)[0]
    const usedIds = new Set([...entries, ...history.flatMap(version => version.entries)].map(entry => entry.id))
    let level = (highest?.level ?? -1) + 1
    while (usedIds.has('elevation.' + level)) level++
    let id = effect ? 'elevation.effect' : 'elevation.' + level
    if (effect) {
      let number = 1
      while (usedIds.has(id)) id = 'elevation.effect-' + ++number
    }
    const name = effect ? 'New effect' : level === 0 ? 'Flat' : 'Level ' + level
    const layers = effect ? [shadowLayer()] : level === 0 ? []
      : highest?.layers.length ? highest.layers.map(layer => ({ ...layer, hidden: false })) : [shadowLayer()]
    updateEntries([...entries, { id, name, ...(effect ? {} : { level }), layers, darkOpacity: effect ? 1 : highest?.darkOpacity ?? 2,
      darkSurface: effect ? '' : highest?.darkSurface || 'colour.bg.surface' }])
    pick(id)
  }
  function save() {
    const issue = entryProblem(entries, colours, selected?.id)
    if (issue) { setMessage(issue); return false }
    const version = { ...current, savedAt: new Date().toISOString(), baseline: opened.live }
    if (!onSave({ ...workspace, elevationHistory: [version, ...history] }, 'Elevation version saved')) {
      setMessage('The version could not be saved. Your edits are still open.')
      return false
    }
    update(undefined)
    setJustSaved(true)
    return true
  }
  function missingUsers(next: readonly ElevationEntry[]) {
    return [...new Set(Object.keys(release.project.foundations.elevation ?? {}).filter(id => !next.some(entry => entry.id === id))
      .flatMap(id => elevationUsers(project, id).map(entity => entity.name)))]
  }
  function publish(version: ElevationVersion) {
    const issue = publicationProblem(version.entries)
    const references = missingUsers(version.entries)
    if (issue || references.length) {
      setMessage(issue ?? 'Move references in ' + references.join(', ') + ' before publishing.')
      return
    }
    const values = elevationValues(version.entries, release.project.foundations)
    const publishedAt = new Date().toISOString()
    const next = { ...workspace, elevationHistory: history.map(item => item === version ? { ...item, publishedAt, values } : item) }
    if (!onSave(next, 'Elevation version published')) { setMessage('The version could not be published.'); return }
    setMessage('')
    setPending(undefined)
  }
  function publicationProblem(entries: readonly ElevationEntry[]) {
    for (const entry of entries) {
      const missing = missingElevationColour(entry, colours) ??
        (entry.darkSurface && !Object.hasOwn(surfaceOptions(colours), entry.darkSurface) ? entry.darkSurface : undefined)
      if (missing) return 'Publish the colour token ' + elevationSurfaceLabel(missing) + ' before publishing Elevation.'
    }
    return entryProblem(entries, colours)
  }
  const preview = <ElevationPreview entry={selected} entries={entries} colours={colours}
    usage={selected ? users[selected.id]?.length ?? 0 : 0} {...(tab === 'preview' ? { mode } : {})} />
  const removalUsers = pending?.action === 'remove' ? users[pending.entry.id] ?? [] : []
  const publishBlocker = pending?.action === 'publish' ? publicationProblem(pending.version.entries) ??
    (missingUsers(pending.version.entries).length ? 'Move these references before publishing: ' + missingUsers(pending.version.entries).join(', ') + '.' : undefined) : undefined

  return <>
    <PageHeader title="Elevation" id="workspace-home" titleRef={titleRef}
      description="Define the levels surfaces sit on. Each level has a stack of shadow layers and a surface colour for dark mode."
      ancestors={[{ label: 'Foundations', href: '#foundations' }]} tabs={{ items: tabs, active: tab, panelId, label: 'Elevation views' }}
      status={dirty ? <SaveStatus state="unsaved" draftStored={persistDraft ? draftStored : undefined} /> : justSaved ? <SaveStatus state="saved" /> : undefined}
      editable={{
        discard: { onClick: discard, disabled: !dirty, disabledReason: 'No unsaved changes to discard.' },
        download: tab === 'docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !live, disabledReason: 'Publish Elevation before downloading.',
          onClick: () => { if (live) downloadReact(elevationReactDownload(live.entries, release.project.foundations, release.bindings)) } },
        save: { onClick: () => save(), disabled: (!dirty && !canSaveCurrent) || Boolean(blocker),
          disabledReason: blocker ?? 'No changes to save.' },
      }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + tab} tabIndex={0}>
      {(message || (dirty && blocker)) && <p className="elevation-blocker" role="status">{message || blocker}</p>}
      {tab === 'levels' && <div className="elevation-layout">
        <LevelList entries={entries} selected={selected?.id} colours={colours} users={users}
          isNew={entry => !Object.hasOwn(project.foundations.elevation ?? {}, entry.id)} onSelect={pick} onAdd={add} />
        {selected ? <LevelEditor key={selected.id} entry={selected} colours={colours} users={users[selected.id] ?? []}
          onChange={next => updateEntries(entries.map(entry => entry.id === next.id ? next : entry))}
          onRemove={() => setPending({ action: 'remove', entry: selected })} />
          : <PalettePanel title="Level editor" className="elevation-editor">{() => <p className="elevation-note">Add a level to edit its shadow layers.</p>}</PalettePanel>}
        {preview}
      </div>}
      {tab === 'preview' && <div className="elevation-preview-tab">
        <PalettePanel title="Preview settings">{() => <>
          <SelectInput label="Level or effect" value={selected?.id ?? ''} onChange={event => pick(event.currentTarget.value)}>
            {!entries.length && <option value="">No levels or effects</option>}
            {entries.map(entry => <option key={entry.id} value={entry.id}>{entryLabel(entry)}</option>)}
          </SelectInput>
          <div className="elevation-filter" role="group" aria-label="Preview mode">
            {(['both', 'light', 'dark'] as const).map(option => <FilterTag key={option}
              label={option === 'both' ? 'Both' : option === 'light' ? 'Light' : 'Dark'} selected={mode === option} onClick={() => setMode(option)} />)}
          </div>
        </> }</PalettePanel>
        {preview}
      </div>}
      {tab === 'docs' && <ElevationDocs route={route + '/docs'} section={section} entries={entries} colours={colours}
        docs={current.documentation ?? emptyDocumentation} downloadRef={docsDownload} history={history}
        onChange={documentation => update({ ...current, documentation })} />}
      {tab === 'history' && <VersionHistory versions={versions} groups={groups} preferDraft publishedIds={published.map(item => item.savedAt)}
        getChanges={(from, to) => {
          const target = snapshot(to)
          return target ? elevationChanges(snapshot(from), target, colours) : []
        }}
        onPublish={(id, label) => { const version = history.find(item => item.savedAt === id); if (version) setPending({ action: 'publish', version, label }) }}
        onRestoreVersion={id => {
          const version = history.find(item => item.savedAt === id)
          if (!version) return
          if (draft) setPending({ action: 'restore', version, label: 'this version' })
          else update(version)
        }} />}
    </div>
    {pending?.action === 'remove' && <TypographyDialog title={'Remove ' + pending.entry.name + '?'}
      description={removalUsers.length ? 'Move the token references in ' + removalUsers.map(user => user.name).join(', ') + ' before removing it.'
        : 'The token will be removed from the working draft. Existing level numbers will stay the same.'}
      onClose={() => setPending(undefined)}>
      <footer className="type-dialog-actions">
        <button type="button" className="onboarding-button" onClick={() => setPending(undefined)}>Close</button>
        {!removalUsers.length && <button type="button" className="onboarding-button" data-destructive="true" onClick={() => {
          updateEntries(entries.filter(entry => entry.id !== pending.entry.id)); setPending(undefined); select(undefined)
        }}>Remove token</button>}
      </footer>
    </TypographyDialog>}
    {pending?.action === 'restore' && <TypographyDialog title="Restore this Elevation version?"
      description="Choose whether to save or discard your current edits before opening this version as a working draft."
      onClose={() => setPending(undefined)}>
      <footer className="type-dialog-actions">
        <button className="onboarding-button" type="button" onClick={() => setPending(undefined)}>Cancel</button>
        <button className="onboarding-button" type="button" onClick={() => {
          const previous = draft
          update(pending.version); setPending(undefined)
          undo.current = toast.show({ tone: 'info', title: 'Elevation version restored as a draft', showTimer: true,
            action: { label: 'Undo', onClick: () => update(previous) } })
        }}>Discard and restore</button>
        <button className="onboarding-button" type="button" data-primary="true" disabled={Boolean(blocker)} onClick={() => {
          if (save()) {
            const restored = { entries: pending.version.entries, documentation: pending.version.documentation ?? emptyDocumentation }
            setDraft(restored)
            setDraftStored(persistDraft && writeElevationDraft(workspace, { ...restored, baseline: entries }))
            setJustSaved(false)
            setPending(undefined)
          }
        }}>Save and restore</button>
      </footer>
    </TypographyDialog>}
    {pending?.action === 'publish' && <TypographyDialog title={'Publish ' + pending.label + '?'}
      description={publishBlocker ?? 'Publishing updates the elevation tokens used by components, patterns and layouts.'} onClose={() => setPending(undefined)}>
      <footer className="type-dialog-actions">
        <button className="onboarding-button" type="button" onClick={() => setPending(undefined)}>Cancel</button>
        <button className="onboarding-button" type="button" data-primary="true" disabled={Boolean(publishBlocker)}
          onClick={() => publish(pending.version)}>Publish</button>
      </footer>
    </TypographyDialog>}
  </>
}

function entryProblem(entries: readonly ElevationEntry[], colours: ElevationColours, selected?: string) {
  const ordered = selected ? [...entries.filter(entry => entry.id === selected), ...entries.filter(entry => entry.id !== selected)] : entries
  for (const entry of ordered) {
    if (!entry.name.trim()) return 'Enter a name for ' + elevationPath(entry.id) + '.'
    if (!entry.original && entry.level !== 0 && !entry.layers.some(layer => !layer.hidden)) return entryLabel(entry) + ' needs a visible shadow layer.'
    const failure = elevationChecks(entry, entries, colours).find(check => check.result === 'fail')
    if (failure?.label === 'Dark surface on canvas') return entryLabel(entry) + ' needs a dark surface that differs from the canvas by at least 1.2:1.'
    if (failure) {
      return entryLabel(entry) + ' must follow the scale order. Adjust the Y offset and blur of its first visible layer.'
    }
  }
}

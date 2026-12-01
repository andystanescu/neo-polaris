import { useId, useRef, useState, type FormEvent, type Ref } from 'react'
import { foundationTokenLabel } from '../domain/catalogue.ts'
import { colourVersionLabel, type HistoryChange } from '../domain/colour-history.ts'
import { changedDocSections, docRequirements, docSectionRequirement, type Documentation } from '../domain/documentation.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { Foundations } from '../domain/foundations.ts'
import { publishedVersions, type SimpleFoundation, type SimpleFoundationVersion } from '../domain/foundation-publication.ts'
import { foundationReactDownload } from '../domain/react-export.ts'
import { TextInput, NumberInput } from './form-fields.tsx'
import { OptionChip } from './option-chip.tsx'
import { IconButton } from './icon-button.tsx'
import { FoundationTokenGroups } from './foundation-token-groups.tsx'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { downloadReact } from './download-file.ts'
import { DocsTemplate, type DocsDownload } from './docs-template.tsx'
import { docDataTable } from './doc-generated-content.tsx'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { readSimpleFoundationDraft, writeSimpleFoundationDraft, type SaveWorkspace, type SimpleFoundationDraft } from './preview-session.ts'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import search from './assets/icon-search.svg'

type Snapshot = { values: Readonly<Record<string, string | number | undefined>>; documentation?: Documentation }
const emptyDocs: Documentation = {}

function changes(category: SimpleFoundation, before: Snapshot | undefined, after: Snapshot): HistoryChange[] {
  const route = '#foundations/' + category
  const result: HistoryChange[] = []
  for (const id of new Set([...Object.keys(before?.values ?? {}), ...Object.keys(after.values)])) {
    const old = before?.values[id], next = after.values[id]
    if (old === next) continue
    const summary = (value: string | number | undefined) => value === undefined ? undefined
      : { label: typeof value === 'number' ? value + ' px' : value }
    result.push({ id, group: 'Tokens', title: foundationTokenLabel(category, id), kind: old === undefined ? 'added' : next === undefined ? 'removed' : 'changed',
      before: summary(old), after: summary(next), href: route + '/tokens', openLabel: 'Open tokens' })
  }
  for (const { id, title } of changedDocSections(before?.documentation, after.documentation)) {
    const summary = (docs: Documentation | undefined) => ({ label: [
      docRequirements[docSectionRequirement(id, docs)], docs?.reviewed?.[id] && 'Review recorded',
      [...(docs?.written?.[id] ?? []), ...(docs?.generatedEdits?.[id] ?? [])].map(block => block.label + '\n' + block.body).join('\n\n'),
    ].filter(Boolean).join('\n') })
    result.push({ id: 'docs:' + id, group: 'Documentation', title, kind: 'changed', before: summary(before?.documentation),
      after: summary(after.documentation), href: route + '/docs/' + id, openLabel: 'Open Docs' })
  }
  return result
}

export function FoundationEditor({ workspace, category, view, section, onSave, titleRef, persistDraft }: {
  workspace: WorkspaceDraft; category: SimpleFoundation; view: string | undefined; section: string | undefined
  onSave: SaveWorkspace; titleRef: Ref<HTMLHeadingElement>; persistDraft: boolean
}) {
  const [editing, setEditing] = useState<string>()
  const [query, setQuery] = useState('')
  const [showUsage, setShowUsage] = useState(false)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [draft, setDraft] = useState(() => persistDraft ? readSimpleFoundationDraft(workspace, category) : undefined)
  const [draftStored, setDraftStored] = useState(true)
  const [pending, setPending] = useState<{ version: SimpleFoundationVersion<SimpleFoundation>; label: string; action: 'publish' | 'restore' }>()
  const form = useRef<HTMLFormElement>(null)
  const docsDownload = useRef<DocsDownload>(null)
  const id = useId()
  const route = '#foundations/' + category
  const tab = view === 'docs' || view === 'history' ? view : 'tokens'
  const tabs = [{ id: 'tokens', label: 'Tokens' }, { id: 'docs', label: 'Docs' }, { id: 'history', label: 'History' }]
    .map(item => ({ ...item, href: route + '/' + item.id }))
  const title = category === 'icons' ? 'Icons' : 'Breakpoints'
  const history: readonly SimpleFoundationVersion<SimpleFoundation>[] = workspace.simpleFoundationHistory?.[category] ?? []
  const published = publishedVersions(history)
  const savedValues = workspace.project.foundations[category] ?? {}
  const values: Snapshot['values'] = draft?.values ?? savedValues
  const docs = draft?.documentation ?? history[0]?.documentation ?? emptyDocs
  const current = { values, documentation: docs }
  const saved = { values: savedValues, documentation: history[0]?.documentation ?? emptyDocs }
  const canSave = Boolean(draft || (Object.keys(savedValues).length && JSON.stringify(savedValues) !== JSON.stringify(history[0]?.values)))
  const dirty = Boolean(draft)
  const searchTerm = query.trim().toLowerCase()
  const entries = Object.keys(values).filter(name => name.toLowerCase().includes(searchTerm) ||
    foundationTokenLabel(category, name).toLowerCase().includes(searchTerm))
  const previous = editing ? values[editing] : undefined
  const versions: HistoryVersion[] = history.map((version, index) => ({ id: version.savedAt, label: colourVersionLabel(index, history.length),
    status: version.publishedAt ? 'Published' : 'Saved', date: formatHistoryDate(version.publishedAt ?? version.savedAt), current: version === published[0] }))
  if (dirty) {
    if (!history.length) versions.push({ id: 'baseline', label: 'Starting values', status: 'Saved' })
    versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })
  }

  function updateDraft(next?: SimpleFoundationDraft) {
    setDraft(next)
    if (persistDraft) setDraftStored(writeSimpleFoundationDraft(workspace, category, next))
  }
  function discard() {
    setEditing(undefined)
    updateDraft()
    setError('')
  }
  function saveSnapshot(next: Snapshot) {
    const values = next.values as NonNullable<Foundations[SimpleFoundation]>
    const version = { ...next, values, savedAt: new Date().toISOString() }
    const project = { ...workspace.project, foundations: { ...workspace.project.foundations, [category]: values } }
    if (onSave({ ...workspace, project, simpleFoundationHistory: { ...workspace.simpleFoundationHistory, [category]: [version, ...history] } },
      title + ' version saved')) discard()
  }
  async function saveToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading) return
    const input = new FormData(event.currentTarget)
    const name = String(input.get('name') ?? '').trim()
    const key = editing || (category === 'breakpoints' ? 'breakpoint.' : '') + foundationTokenLabel(category, name).replaceAll('/', '.')
    if (!editing && (!name || Object.hasOwn(values, key))) { setError('Enter a unique token name.'); return }
    let value: string | number
    if (category === 'breakpoints') {
      const raw = String(input.get('value') ?? '').trim()
      value = Number(raw)
      if (!raw || !Number.isFinite(value) || value < 0) { setError('Enter a non-negative number.'); return }
    } else {
      const file = input.get('icon')
      if (!(file instanceof File) || !file.size) { setError('Choose an SVG file.'); return }
      setReading(true)
      try {
        value = await file.text()
        const root = new DOMParser().parseFromString(value, 'image/svg+xml').documentElement
        if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error()
      } catch {
        setError('Choose a valid SVG file.')
        return
      } finally { setReading(false) }
    }
    saveSnapshot({ ...current, values: { ...values, [key]: value } })
  }

  const exactRows = Object.entries(values).flatMap(([token, value]) => value === undefined ? [] :
    [[foundationTokenLabel(category, token), typeof value === 'number' ? value + ' px' : 'SVG']])
  const getSnapshot = (key?: string) => key === 'workspace' ? current : key === 'baseline' ? saved : history.find(version => version.savedAt === key)
  return <>
    <PageHeader title={title} id="workspace-home" titleRef={titleRef}
      ancestors={[{ label: 'Foundations', href: '#foundations' }]} tabs={{ items: tabs, active: tab, panelId: id, label: title + ' views' }}
      status={dirty ? <SaveStatus state="unsaved" draftStored={persistDraft ? draftStored : undefined} /> : undefined}
      editable={{
        discard: { onClick: discard, disabled: (!dirty && editing === undefined) || reading, disabledReason: 'No unsaved changes to discard.' },
        download: tab === 'docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !published[0], disabledReason: 'Publish a version before downloading.',
            onClick: () => { if (published[0]) downloadReact(foundationReactDownload(category, published[0].values)) } },
        save: { onClick: () => { if (tab === 'tokens' && editing !== undefined) form.current?.requestSubmit(); else saveSnapshot(current) },
          disabled: (!(tab === 'tokens' && editing !== undefined) && !canSave) || reading, disabledReason: 'No changes to save.' },
      }} />
    <div id={id} role="tabpanel" aria-labelledby={id + '-' + tab} tabIndex={0}>
      {tab === 'docs' && <DocsTemplate name={title} route={route + '/docs'} section={section} docs={docs} starter={{}}
        onChange={documentation => updateDraft({ ...draft, documentation })} downloadRef={docsDownload} historyHref={route + '/history'}
        content={{ variants: { title: 'Tokens & modes', generatedEmpty: !exactRows.length, generated: [{
          id: 'tokens', label: title + ' reference', reference: true, source: 'Token values',
          ...docDataTable(['Token', category === 'icons' ? 'Format' : 'Threshold'], exactRows, 'No tokens have been defined.'),
        }] } }} />}
      {tab === 'history' && <VersionHistory versions={versions} groups={['Tokens', 'Documentation']} preferDraft
        publishedIds={published.map(version => version.savedAt)} getChanges={(from, to) => {
          const target = getSnapshot(to)
          return target ? changes(category, getSnapshot(from), target) : []
        }} onPublish={(key, label) => {
          const version = history.find(item => item.savedAt === key && !item.publishedAt)
          if (version) setPending({ version, label, action: 'publish' })
        }} onRestoreVersion={key => {
          const index = history.findIndex(item => item.savedAt === key)
          const version = history[index]
          if (version) setPending({ version, label: colourVersionLabel(index, history.length), action: 'restore' })
        }} />}
      {tab === 'tokens' && <section className="onboarding-panel reuse-editor">
        <div className="reuse-filter">
          <TextInput label={'Search ' + title.toLowerCase()} type="search" value={query}
            onChange={event => setQuery(event.currentTarget.value)} error={undefined} />
          <IconButton label="Clear search" disabled={!query} disabledReason="The search is empty." onClick={() => setQuery('')}>
            <img src={search} alt="" width="18" height="18" />
          </IconButton>
          <OptionChip label="Show usage" selected={showUsage} onSelect={() => setShowUsage(!showUsage)} />
        </div>
        {entries.length ? <FoundationTokenGroups category={category} tokens={entries} renderValue={name => {
          const value = values[name]
          const count = showUsage ? Object.values(workspace.project.versions).filter(version => version && version.kind !== 'component' &&
            version.regions.some(region => region.responsive.some(rule => rule.from === name))).length : 0
          return <>{category === 'icons' && typeof value === 'string'
            ? <img alt="" width="32" height="32" src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(value)} />
            : <code>{value}px</code>}
            {showUsage && <small>{count} version references</small>}
            <button className="onboarding-button" type="button" onClick={() => { setEditing(name); setError('') }}>Edit</button>
          </>
        }} /> : <p>{query ? 'No matching entries.' : 'No entries yet.'}</p>}
        {editing === undefined ? <button className="onboarding-button" type="button" onClick={() => { setEditing(''); setError('') }}>Add token</button>
          : <form className="reuse-form" key={editing} ref={form} onSubmit={saveToken}>
            <TextInput label="Token name" name="name" defaultValue={foundationTokenLabel(category, editing)} readOnly={Boolean(editing)} required error={undefined} autoFocus />
            {category === 'breakpoints' ? <NumberInput name="value" label="Value" unit="px" min={0} step="any"
              defaultValue={typeof previous === 'number' ? previous : ''} required error={undefined} />
              : <TextInput label="SVG icon" name="icon" type="file" accept=".svg,image/svg+xml" required error={undefined} />}
            {error && <p role="alert">{error}</p>}
            <button type="submit" hidden disabled={reading}>Save token</button>
          </form>}
      </section>}
    </div>
    {pending && <TypographyDialog title={(pending.action === 'publish' ? 'Publish ' : 'Restore ') + pending.label + '?'}
      description={pending.action === 'publish' ? 'This version becomes available to the rest of Polaris.'
        : 'This version will replace the current working draft.'} onClose={() => setPending(undefined)}>
      <footer className="type-dialog-actions">
        <button className="onboarding-button" type="button" onClick={() => setPending(undefined)}>Cancel</button>
        <button className="onboarding-button" type="button" data-primary="true" onClick={() => {
          if (pending.action === 'publish') {
            const records = history.map(version => version === pending.version ? { ...version, publishedAt: new Date().toISOString() } : version)
            if (!onSave({ ...workspace, simpleFoundationHistory: { ...workspace.simpleFoundationHistory, [category]: records } }, title + ' version published')) return
          } else {
            setEditing(undefined)
            updateDraft({ values: pending.version.values, documentation: pending.version.documentation ?? emptyDocs })
          }
          setPending(undefined)
        }}>{pending.action === 'publish' ? 'Publish' : 'Restore as draft'}</button>
      </footer>
    </TypographyDialog>}
  </>
}

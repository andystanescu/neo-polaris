import { useId, useMemo, useRef, useState, type Ref } from 'react'
import { colourVersionLabel, type HistoryChange } from '../domain/colour-history.ts'
import { changedDocSections, docRequirements, docSectionRequirement, type Documentation } from '../domain/documentation.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { Foundations } from '../domain/foundations.ts'
import { publishedFoundationState, publishedVersions, type SimpleFoundationVersion } from '../domain/foundation-publication.ts'
import { defaultIconDetails, defaultIconRules, iconCategories, iconConsumers, iconDrawingRules, iconMaxMargin, iconNamePattern, iconNameStatus, iconPlacements, iconUsageByEntity, type IconDetails, type IconSettings } from '../domain/icon-library.ts'
import { resolveSemanticColours } from '../domain/colours.ts'
import { foundationReactDownload } from '../domain/react-export.ts'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { downloadReact } from './download-file.ts'
import { DocsTemplate, type DocsDownload, type DocSectionsContent } from './docs-template.tsx'
import { docDataTable } from './doc-generated-content.tsx'
import type { Project } from '../domain/project.ts'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { readSimpleFoundationDraft, writeSimpleFoundationDraft, type SaveWorkspace, type SimpleFoundationDraft } from './preview-session.ts'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import { IconLibraryPanels } from './icon-library-panels.tsx'
import { IconStylePanels, IconUsagePanels, type IconAuditEntry } from './icon-library-audits.tsx'
import { IconImportReview, readIconFiles, type IconImportCandidate } from './icon-library-import.tsx'
import { fixIcon, iconSvgWithStrokeScaling, inspectIcon } from './icon-svg.ts'
import { VersionIssues } from './version-issues.tsx'
import './icon-library.css'

type Snapshot = { values: NonNullable<Foundations['icons']>; documentation?: Documentation; iconSettings?: IconSettings }
const emptyDocs: Documentation = {}
const emptySettings: IconSettings = { rules: defaultIconRules, details: {} }
const route = '#foundations/icons'
const tabs = ['Library', 'Style', 'Usage', 'Docs', 'History'].map(label => ({ id: label.toLowerCase(), label, href: route + '/' + label.toLowerCase() }))
const descriptions: Record<string, string> = {
  library: 'Browse icons by category, edit their details, or add SVG files. Every file is checked against the drawing rules.',
  style: 'Set the canvas, safe area and line style. Review which icons follow the rules and fix those that need attention.',
  usage: 'See where each icon is used, at what size and colour, and whether it has a name for screen readers.',
  docs: 'Write guidance for the Icons library. The drawing rules, icon list and recorded usage are generated from this version.',
  history: 'Compare changes to icons, drawing rules and documentation, and see which items use the icons that changed.',
}
export const iconsLibraryDoc = '#library/icons-doc'

function auditIcons(values: Snapshot['values'], settings: IconSettings) {
  return Object.entries(values).flatMap(([name, svg]) => {
    if (!svg) return []
    const details = Object.hasOwn(settings.details, name) ? settings.details[name] : undefined
    const rules = iconDrawingRules(settings.rules, details)
    return [{ name, svg, stroke: rules.stroke, canvas: rules.canvas, margin: rules.margin, smaller: rules.smaller,
      audit: inspectIcon(svg, name, rules) }]
  })
}

function drawingIssues(audits: ReturnType<typeof auditIcons>) {
  const findings = audits.flatMap(({ name, audit }) => {
    const checks = audit.checks.filter(check => check.result === 'fail' || check.result === 'warning')
    return checks.length ? [name + ': ' + checks.map(check => check.label + ' (' + check.value + ')').join(', ')] : []
  })
  return [...findings.slice(0, 3), findings.length > 3
    ? `${findings.length - 3} more icons have findings. Review the remaining icons in Style.` : undefined]
}

function iconsDocContent(values: Snapshot['values'], settings: IconSettings, project: Project): DocSectionsContent {
  const names = Object.keys(values)
  const details = (name: string) => Object.hasOwn(settings.details, name) ? settings.details[name] ?? defaultIconDetails(name) : defaultIconDetails(name)
  const placements = iconPlacements(project, settings.details, settings.rules)
  const uses = names.flatMap(name => placements.get(name) ?? [])
  const sizes = [...new Set(uses.map(use => use.size))].sort((a, b) => a - b)
  return {
    anatomy: { title: 'Scale', description: 'The library’s categories, drawing rules and recorded sizes.',
      action: { label: 'Open Library tab', href: route + '/library' }, generated: [
        { id: 'categories', label: 'Library categories', source: 'Icon Library', reference: true,
          ...docDataTable(['Category', 'Icons'], iconCategories.map(category => [category, names.filter(name => details(name).category === category).length]), '') },
        { id: 'style', label: 'Drawing rules', source: 'Icon Style', reference: true,
          ...docDataTable(['Property', 'Value'], [['Canvas', settings.rules.canvas + 'px'], ['Safe margin', settings.rules.margin + 'px'],
            ['Line thickness', settings.rules.stroke + 'px'], ['Caps', settings.rules.cap], ['Joins', settings.rules.join], ['Fill', settings.rules.fill]], '') },
        { id: 'sizes', label: 'Sizes in use', source: 'Icon Usage', reference: true,
          ...docDataTable(['Size', 'Items using icons'], sizes.map(size => [size + 'px', iconUsageByEntity(uses.filter(use => use.size === size)).size]), 'No saved uses yet.') },
      ],
    },
    variants: { title: 'Tokens & modes', generatedEmpty: !names.length, generated: [{
      id: 'tokens', label: 'Icon reference', reference: true, source: 'Icon Library',
      ...docDataTable(['Token', 'Category', 'Tags', 'Accessible name'], names.map(name => {
        const entry = details(name)
        return ['icons/' + name, entry.category, entry.tags.join(', ') || '—', entry.decorative ? 'Decorative' : entry.label || 'Provide a name']
      }), 'No icons have been defined.'),
    }] },
  }
}

export function PublishedIconsDocs({ workspace, section }: { workspace: WorkspaceDraft; section: string | undefined }) {
  const published = publishedVersions(workspace.simpleFoundationHistory?.icons)[0]
  if (!published) return <section className="onboarding-panel"><h2>No published icon version yet</h2>
    <p>Icons documentation appears here after a version is published.</p></section>
  return <DocsTemplate name="Icons" route={iconsLibraryDoc} section={section} docs={published.documentation ?? emptyDocs}
    starter={{}} content={iconsDocContent(published.values, published.iconSettings ?? emptySettings, workspace.project)} />
}

function changes(before: Snapshot | undefined, after: Snapshot): HistoryChange[] {
  const result: HistoryChange[] = []
  for (const id of new Set([...Object.keys(before?.values ?? {}), ...Object.keys(after.values)])) {
    const old = before?.values[id], next = after.values[id]
    const oldDetails = before?.iconSettings?.details[id], newDetails = after.iconSettings?.details[id]
    if (old === next && JSON.stringify(oldDetails) === JSON.stringify(newDetails)) continue
    const summary = (value: string | undefined, details: IconDetails | undefined) => value === undefined ? undefined
      : { label: ['SVG', details?.category, details?.drawingStyle,
        details?.strokeOverride !== undefined && details.strokeOverride + 'px line thickness',
        details?.capOverride && details.capOverride + ' line ends', details?.joinOverride && details.joinOverride + ' line joins',
        details?.canvasOverride !== undefined && details.canvasOverride + 'px canvas',
        details?.marginOverride !== undefined && details.marginOverride + 'px safe-area margin',
        details?.smallerOverride && (details.smallerOverride === 'keep' ? 'Keep line thickness' : 'Scale line thickness'),
        details?.tags.join(', '), details?.label, details?.sizeOverrides &&
        Object.entries(details.sizeOverrides).map(([from, to]) => from + 'px → ' + to + 'px').join(', ')].filter(Boolean).join(' · ') }
    result.push({ id, group: 'Icons', title: id, kind: old === undefined ? 'added' : next === undefined ? 'removed' : 'changed',
      before: summary(old, oldDetails), after: summary(next, newDetails), href: route + '/library/' + encodeURIComponent(id), openLabel: 'Open icon' })
  }
  for (const { id, title } of changedDocSections(before?.documentation, after.documentation)) {
    const summary = (docs: Documentation | undefined) => ({ label: [
      docRequirements[docSectionRequirement(id, docs)], docs?.reviewed?.[id] && 'Review recorded',
      [...(docs?.written?.[id] ?? []), ...(docs?.generatedEdits?.[id] ?? [])].map(block => block.label + '\n' + block.body).join('\n\n'),
    ].filter(Boolean).join('\n') })
    result.push({ id: 'docs:' + id, group: 'Documentation', title, kind: 'changed', before: summary(before?.documentation),
      after: summary(after.documentation), href: route + '/docs/' + id, openLabel: 'Open Docs' })
  }
  if (JSON.stringify(before?.iconSettings?.rules ?? defaultIconRules) !== JSON.stringify(after.iconSettings?.rules ?? defaultIconRules)) {
    const describe = (snapshot?: Snapshot) => ({ label: JSON.stringify(snapshot?.iconSettings?.rules ?? defaultIconRules, null, 2) })
    result.push({ id: 'style', group: 'Drawing rules', title: 'Drawing rules', kind: 'changed',
      before: describe(before), after: describe(after), href: route + '/style', openLabel: 'Open Style' })
  }
  return result
}

export function FoundationEditor({ workspace, view, section, onSave, titleRef, persistDraft }: {
  workspace: WorkspaceDraft; view: string | undefined; section: string | undefined
  onSave: SaveWorkspace; titleRef: Ref<HTMLHeadingElement>; persistDraft: boolean
}) {
  const [selection, setSelection] = useState<string>()
  const [showAll, setShowAll] = useState(false)
  const [notice, setNotice] = useState('')
  const [reading, setReading] = useState(false)
  const [importFiles, setImportFiles] = useState<readonly IconImportCandidate[]>([])
  const [importSelection, setImportSelection] = useState('')
  const [blockedRetire, setBlockedRetire] = useState<string>()
  const [draft, setDraft] = useState(() => persistDraft ? readSimpleFoundationDraft(workspace, 'icons') : undefined)
  const [draftStored, setDraftStored] = useState(true)
  const [pending, setPending] = useState<{ version: SimpleFoundationVersion<'icons'>; label: string; action: 'publish' | 'restore' }>()
  const [retireTarget, setRetireTarget] = useState<string>()
  const docsDownload = useRef<DocsDownload>(null)
  const id = useId()
  const tab = tabs.some(tab => tab.id === view) ? view! : 'library'
  const history: readonly SimpleFoundationVersion<'icons'>[] = workspace.simpleFoundationHistory?.icons ?? []
  const published = publishedVersions(history)
  const savedValues = workspace.project.foundations.icons ?? {}
  const values = (draft?.values ?? savedValues) as Snapshot['values']
  const docs = draft?.documentation ?? history[0]?.documentation ?? emptyDocs
  const savedSettings = history[0]?.iconSettings ?? emptySettings
  const settings = draft?.iconSettings ?? savedSettings
  const current = { values, documentation: docs, iconSettings: settings }
  const saved = { values: savedValues, documentation: history[0]?.documentation ?? emptyDocs, iconSettings: savedSettings }
  const canSave = Boolean(draft || (Object.keys(savedValues).length && JSON.stringify(savedValues) !== JSON.stringify(history[0]?.values)))
  const dirty = Boolean(draft)
  const placements = useMemo(() => iconPlacements(workspace.project, settings.details, settings.rules), [workspace.project, settings])
  const audits = useMemo(() => auditIcons(values, settings), [values, settings])
  const entries: IconAuditEntry[] = audits.map(entry => ({ ...entry, uses: placements.get(entry.name) ?? [],
    nameStatus: iconNameStatus(Object.hasOwn(settings.details, entry.name) ? settings.details[entry.name] : undefined) }))
  let linked: string | undefined
  try { linked = decodeURIComponent(section ?? (tab === 'library' && view && !['library', 'tokens'].includes(view) ? view : '')) } catch { /* Ignore an invalid link. */ }
  const selected = entries.find(entry => entry.name === (selection ?? linked)) ?? entries[0]
  const release = useMemo(() => publishedFoundationState(workspace), [workspace])
  const previewColours = resolveSemanticColours(release.project.foundations.colours, release.bindings,
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  const rulesChanged = JSON.stringify(settings.rules) !== JSON.stringify(savedSettings.rules)
  const publishedIcons = new Set(published.flatMap(version => Object.keys(version.values)))
  function referencedRemovals(next: Snapshot['values']) {
    return [...publishedIcons].filter(name => !next[name] && iconConsumers(workspace.project, name).length)
      .map(name => name + ' is still referenced by a component, pattern, or layout.')
  }
  const publishDrawingIssues = useMemo(() => pending?.action === 'publish'
    ? drawingIssues(auditIcons(pending.version.values, pending.version.iconSettings ?? emptySettings)) : [], [pending])
  const publishIssues = pending?.action === 'publish'
    ? [...publishDrawingIssues, ...referencedRemovals(pending.version.values)] : []
  const queued = changes(saved, current).filter(change => change.group === 'Icons').map(change => ({
    name: change.id, title: (change.kind === 'removed' ? 'Retire ' : change.kind === 'added' ? 'Add ' : 'Update ') + change.title,
    detail: change.after?.label ?? 'Icon removed from this draft', onRemove: () => {
      const { [change.id]: _svg, ...remaining } = values
      const { [change.id]: _metadata, ...details } = settings.details
      const prior = savedValues[change.id]
      const previousDetails = savedSettings.details[change.id]
      updateDraft({ ...current, values: prior ? { ...remaining, [change.id]: prior } : remaining,
        iconSettings: { ...settings, details: previousDetails ? { ...details, [change.id]: previousDetails } : details },
      })
    },
  }))
  const versions: HistoryVersion[] = history.map((version, index) => ({ id: version.savedAt, label: colourVersionLabel(index, history.length),
    status: version.publishedAt ? 'Published' : 'Saved', date: formatHistoryDate(version.publishedAt ?? version.savedAt), current: version === published[0] }))
  if (dirty) {
    if (!history.length) versions.push({ id: 'baseline', label: 'Starting values', status: 'Saved' })
    versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })
  }

  function updateDraft(next?: SimpleFoundationDraft) {
    setDraft(next)
    if (persistDraft) setDraftStored(writeSimpleFoundationDraft(workspace, 'icons', next))
  }
  function discard() {
    updateDraft()
    setImportFiles([])
    setBlockedRetire(undefined)
    setNotice('')
  }
  function saveSnapshot() {
    const version = { ...current, savedAt: new Date().toISOString() }
    const project = { ...workspace.project, foundations: { ...workspace.project.foundations, icons: values } }
    if (onSave({ ...workspace, project, simpleFoundationHistory: { ...workspace.simpleFoundationHistory, icons: [version, ...history] } },
      'Icons version saved')) discard()
  }
  async function loadFiles(files: readonly File[]) {
    if (!files.length || reading) return
    setReading(true)
    try {
      const { icons, notices } = await readIconFiles(files)
      setImportFiles(icons)
      setImportSelection(icons[0]?.id ?? '')
      setNotice(notices.join(' '))
    } finally { setReading(false) }
  }
  function acceptFiles(files: readonly IconImportCandidate[]) {
    const nextValues = { ...values }, details = { ...settings.details }
    for (const file of files) {
      nextValues[file.name] = iconSvgWithStrokeScaling(file.svg, iconDrawingRules(settings.rules, file.details).smaller)
      details[file.name] = file.details
    }
    updateDraft({ ...current, values: nextValues, iconSettings: { ...settings, details } })
    setSelection(files[0]?.name)
    setImportFiles(importFiles.filter(file => !files.includes(file)))
    setNotice(files.length + (files.length === 1 ? ' icon added' : ' icons added') + ' to the draft.')
  }
  function changeDetails(name: string, details: IconDetails) {
    const previous = Object.hasOwn(settings.details, name) ? settings.details[name] : undefined
    const svg = values[name]
    const nextValues = svg && details.smallerOverride !== previous?.smallerOverride
      ? { ...values, [name]: iconSvgWithStrokeScaling(svg, iconDrawingRules(settings.rules, details).smaller) } : values
    updateDraft({ ...current, values: nextValues, iconSettings: { ...settings, details: { ...settings.details, [name]: details } } })
  }
  function changeRules(rules: IconSettings['rules']) {
    const nextValues = rules.smaller === settings.rules.smaller ? values : Object.fromEntries(Object.entries(values).map(([name, svg]) => {
      const details = Object.hasOwn(settings.details, name) ? settings.details[name] : undefined
      return [name, svg && details?.smallerOverride === undefined ? iconSvgWithStrokeScaling(svg, rules.smaller) : svg]
    }))
    updateDraft({ ...current, values: nextValues, iconSettings: { ...settings, rules } })
  }
  function rename(name: string, next: string) {
    if (name === next) return
    if (!iconNamePattern.test(next) || Object.hasOwn(values, next)) return 'Enter a unique name in lowercase with dashes.'
    if (iconConsumers(workspace.project, name).length) return 'This icon is referenced by a component. Replace those references before renaming it.'
    const { [name]: svg, ...remaining } = values
    const { [name]: details, ...metadata } = settings.details
    updateDraft({ ...current, values: { ...remaining, [next]: svg }, iconSettings: {
      ...settings, details: { ...metadata, [next]: details ?? defaultIconDetails(name) },
    } })
    setSelection(next)
  }
  function applyFix(entry: IconAuditEntry) {
    const details = Object.hasOwn(settings.details, entry.name) ? settings.details[entry.name] : undefined
    const svg = fixIcon(entry.svg, iconDrawingRules(settings.rules, details))
    if (!svg) { setNotice('This drawing needs to be edited in a vector editor.'); return }
    updateDraft({ ...current, values: { ...values, [entry.name]: svg } })
    setNotice('Applied drawing fixes to ' + entry.name + '.')
  }
  function reviewRetire(name: string) {
    if (iconConsumers(workspace.project, name).length) { setBlockedRetire(name); return }
    setRetireTarget(name)
  }
  function retire(name: string) {
    if (iconConsumers(workspace.project, name).length) { setBlockedRetire(name); return }
    const { [name]: _svg, ...remaining } = values
    const { [name]: _details, ...details } = settings.details
    updateDraft({ ...current, values: remaining, iconSettings: { ...settings, details } })
    setSelection(undefined)
    setNotice(name + ' was retired in the draft.')
  }
  function openLibrary(name: string) {
    setSelection(undefined)
    window.location.hash = route + '/library/' + encodeURIComponent(name)
  }
  const activeImport = importFiles.find(file => file.id === importSelection) ?? importFiles[0]
  const getSnapshot = (key?: string) => key === 'workspace' ? current : key === 'baseline' ? saved : history.find(version => version.savedAt === key)
  return <>
    <PageHeader title="Icons" id="workspace-home" titleRef={titleRef}
      {...(descriptions[tab] ? { description: descriptions[tab]! } : {})}
      ancestors={[{ label: 'Foundations', href: '#foundations' }]} tabs={{ items: tabs, active: tab, panelId: id, label: 'Icons views' }}
      status={dirty ? <SaveStatus state="unsaved" draftStored={persistDraft ? draftStored : undefined} /> : undefined}
      editable={{
        discard: { onClick: discard, disabled: (!dirty && !blockedRetire && !importFiles.length) || reading, disabledReason: 'No unsaved changes to discard.' },
        download: tab === 'docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !published[0], disabledReason: 'Publish a version before downloading.',
            onClick: () => { if (published[0]) downloadReact(foundationReactDownload('icons', published[0].values)) } },
        save: { label: 'Save version', onClick: saveSnapshot, disabled: !canSave, disabledReason: 'No changes to save.' },
      }} />
    <div id={id} role="tabpanel" aria-labelledby={id + '-' + tab} tabIndex={0}>
      {notice && <p className="icon-notice" role="status">{notice}</p>}
      {tab === 'style' && <VersionIssues dismissKey={workspace.name + ':icons:style'} issues={drawingIssues(audits)} />}
      {tab === 'usage' && <VersionIssues dismissKey={workspace.name + ':icons:usage'} issues={[...referencedRemovals(values),
        blockedRetire && blockedRetire + ' is still in use. Review its uses before retiring it.']} />}
      {tab === 'docs' && <DocsTemplate name="Icons" route={route + '/docs'} section={section} docs={docs} starter={{}}
        onChange={documentation => updateDraft({ ...current, documentation })} downloadRef={docsDownload} historyHref={route + '/history'}
        libraryHref={iconsLibraryDoc} content={iconsDocContent(values, settings, workspace.project)} />}
      {tab === 'history' && <VersionHistory versions={versions} groups={['Icons', 'Drawing rules', 'Documentation']} preferDraft
        publishedIds={published.map(version => version.savedAt)} getChanges={(from, to) => {
          const target = getSnapshot(to)
          return target ? changes(getSnapshot(from), target).map(change => change.group === 'Icons' ? {
            ...change, related: iconConsumers(workspace.project, change.id).map(id => ({
              id, name: workspace.project.entities[id]?.name ?? id,
              href: '#' + ((workspace.project.entities[id]?.kind ?? 'component') + 's') + '/' + encodeURIComponent(id),
              kind: workspace.project.entities[id]?.kind ?? 'component', version: '',
            })),
          } : change) : []
        }} onRestore={(change, key) => {
          const source = getSnapshot(key)
          if (!source) return
          if (change.group === 'Icons' && source.values[change.id]) updateDraft({ ...current,
            values: { ...values, [change.id]: source.values[change.id] },
            iconSettings: { ...settings, details: { ...settings.details,
              [change.id]: source.iconSettings?.details[change.id] ?? defaultIconDetails(change.id) } },
          })
          else if (change.group === 'Drawing rules') changeRules(source.iconSettings?.rules ?? defaultIconRules)
        }} onPublish={(key, label) => {
          const version = history.find(item => item.savedAt === key && !item.publishedAt)
          if (version) setPending({ version, label, action: 'publish' })
        }} onRestoreVersion={key => {
          const index = history.findIndex(item => item.savedAt === key)
          const version = history[index]
          if (version) setPending({ version, label: colourVersionLabel(index, history.length), action: 'restore' })
        }} />}
      {tab === 'library' && <IconLibraryPanels {...{ entries, selected, settings, reading }} busy={reading}
        onSelect={setSelection} onDetails={changeDetails} onRename={rename} onFiles={loadFiles} onFix={applyFix} colours={previewColours}
        newIcons={new Set(Object.keys(values).filter(name => !Object.hasOwn(savedValues, name)))}
        review={activeImport ? grid => <IconImportReview files={importFiles} selected={activeImport} existing={values}
          rules={settings.rules} onSelect={setImportSelection} onFiles={setImportFiles} onAccept={acceptFiles}
          onCancel={() => setImportFiles([])}>{grid}</IconImportReview> : undefined} />}
      {tab === 'style' && <IconStylePanels rules={settings.rules} entries={entries} selected={selected} onSelect={setSelection}
        details={selected && (Object.hasOwn(settings.details, selected.name) ? settings.details[selected.name] : undefined)}
        onDetails={details => { if (selected) changeDetails(selected.name, details) }}
        onLibrary={openLibrary} onFix={applyFix} showAll={showAll} setShowAll={setShowAll} canUndo={rulesChanged}
        onUndo={() => changeRules(savedSettings.rules)}
        onRules={rules => changeRules({ ...rules, margin: Math.min(rules.margin, iconMaxMargin(rules.canvas)) })} />}
      {tab === 'usage' && <IconUsagePanels {...{ entries, selected, queued }} onSelect={setSelection} onLibrary={openLibrary}
        onRetire={reviewRetire} blocked={blockedRetire} onCancelRetire={() => setBlockedRetire(undefined)}
        onResize={name => {
          const details = settings.details[name] ?? defaultIconDetails(name)
          changeDetails(name, { ...details, sizeOverrides: { ...details.sizeOverrides, 18: 16 } })
          setNotice('18px placements will use 16px after publication.')
        }} />}
    </div>
    {pending && <TypographyDialog title={(pending.action === 'publish' ? 'Publish ' : 'Restore ') + pending.label + '?'}
      description={pending.action === 'publish' ? 'This icon library becomes available to design-system components, patterns, layouts, and exports.'
        : 'This version will replace the current working draft.'} onClose={() => setPending(undefined)}>
      <VersionIssues issues={publishIssues} />
      <footer className="type-dialog-actions">
        <button className="onboarding-button" type="button" onClick={() => setPending(undefined)}>Cancel</button>
        <button className="onboarding-button" type="button" data-primary="true" onClick={() => {
          if (pending.action === 'publish') {
            const records = history.map(version => version === pending.version ? { ...version, publishedAt: new Date().toISOString() } : version)
            if (!onSave({ ...workspace, simpleFoundationHistory: { ...workspace.simpleFoundationHistory, icons: records } }, 'Icons version published')) return
          } else {
            setSelection(undefined)
            updateDraft({ values: pending.version.values, documentation: pending.version.documentation ?? emptyDocs,
              iconSettings: pending.version.iconSettings ?? emptySettings })
          }
          setPending(undefined)
        }}>{pending.action === 'publish' ? 'Publish' : 'Restore as draft'}</button>
      </footer>
    </TypographyDialog>}
    {retireTarget && <TypographyDialog title={'Retire ' + retireTarget + '?'}
      description="The icon will stay available in published versions until you save and publish this change." onClose={() => setRetireTarget(undefined)}>
      <footer className="type-dialog-actions">
        <button type="button" className="onboarding-button" onClick={() => setRetireTarget(undefined)}>Cancel</button>
        <button type="button" className="onboarding-button" data-primary="true" onClick={() => { retire(retireTarget); setRetireTarget(undefined) }}>Retire icon</button>
      </footer>
    </TypographyDialog>}
  </>
}

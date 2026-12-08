import { useMemo, useRef, useState, type Ref } from 'react'
import { foundationTokenLabel, foundationTokenPrefixes } from '../domain/catalogue.ts'
import { changedDocSections, docRequirements, docSectionRequirement, type DocStarter } from '../domain/documentation.ts'
import { dimensionDownload, dimensionKinds, dimensionLabels, dimensionOrderIssue, dimensionTokenValue, dimensionValue, orderedDimensionSteps, orderedDimensionTokens,
  openDimensions, recoverDimensionsDraft, resolveDimensions, type DimensionKind, type DimensionSettings, type DimensionVersion } from '../domain/dimensions.ts'
import { colourVersionLabel, type HistoryChange } from '../domain/colour-history.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { publishedVersions } from '../domain/foundation-publication.ts'
import { DocsTemplate, type DocsDownload, type DocSectionsContent } from './docs-template.tsx'
import { docDataTable, docGuidance } from './doc-generated-content.tsx'
import { DimensionMappings, DimensionScale, dimensionStepError } from './dimensions-editor.tsx'
import { downloadFile } from './download-file.ts'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { readDimensionsDraft, writeDimensionsDraft, type SaveWorkspace } from './preview-session.ts'
import { useToast } from './toast.tsx'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import { VersionIssues } from './version-issues.tsx'
import './dimensions.css'

function dimensionVersionIssues(settings: DimensionSettings) {
  return [
    dimensionOrderIssue({ ...settings, steps: orderedDimensionSteps(settings) }) ? 'Some scale steps share a value.' : undefined,
    settings.steps.some(step => dimensionStepError(settings, step)) ? 'Use a unique name for every scale step.' : undefined,
  ]
}

const route = '#foundations/dimensions'
const panelId = 'dimensions-panel'
const tabs = [
  { id: 'scale', label: 'Scale' }, { id: 'spacing', label: 'Spacing' }, { id: 'size', label: 'Size' },
  { id: 'radius', label: 'Radius' }, { id: 'docs', label: 'Docs' }, { id: 'history', label: 'History' },
].map(tab => ({ ...tab, href: route + '/' + tab.id }))
const kinds = { spacing: 'spacing', size: 'sizes', radius: 'radii' } as const satisfies Record<string, DimensionKind>
const descriptions: Record<string, string> = {
  scale: 'Set a base unit, add scale steps and lock the values you want to keep. Spacing, size and radius tokens share this scale.',
  spacing: 'Map inset, stack, inline and other spacing tokens to steps on the shared scale.',
  size: 'Map controls, icons and other sizes to shared scale steps and review control targets.',
  radius: 'Map corner radius tokens to shared scale steps and preview the effect on surfaces.',
  docs: 'Document how to apply the scale and its tokens in another system.',
  history: 'Compare saved scale, token and documentation changes, or restore a version.',
}
const starter: DocStarter = {
  overview: [{ id: 'intro', label: 'Overview', body: 'Spacing, size and radius tokens use a shared scale. Bind an interface role to a named token and resolve its pixel value from the reference.' }],
  usage: [{ id: 'usage', label: 'Choosing a token', body: 'Use spacing roles for padding and gaps, size roles for measurements such as control height, and radius roles for corners.' }],
}
const emptyHistory: readonly DimensionVersion[] = []

function DimensionsDocs({ settings, section, downloadRef, history, onChange }: {
  settings: DimensionSettings; section: string | undefined; downloadRef: React.Ref<DocsDownload>
  history: readonly DimensionVersion[]; onChange: (settings: DimensionSettings) => void
}) {
  const content: DocSectionsContent = {
    anatomy: { title: 'Scale', generated: [
      { id: 'steps', label: 'Shared scale reference', source: 'Scale values', reference: true,
        ...docDataTable(['Step', 'Pixels', 'Rule'], orderedDimensionSteps(settings).map(step => [step.name, dimensionValue(step, settings.base),
          step.lockedValue === undefined ? 'Base × ' + step.factor : 'Fixed value']), 'No steps are defined.') },
    ] },
    variants: { title: 'Token mappings', generatedEmpty: !dimensionKinds.some(kind => Object.keys(settings.mappings[kind]).length),
      generated: dimensionKinds.map(kind => ({
      id: kind, label: dimensionLabels[kind] + ' tokens', source: 'Resolved dimensions', reference: true,
      ...docDataTable(['Token', 'Scale step', 'Pixels'], orderedDimensionTokens(settings, kind).flatMap(([token, id]) => {
        const step = settings.steps.find(entry => entry.id === id)
        return step ? [[foundationTokenPrefixes[kind] + '/' + foundationTokenLabel(kind, token), step.name,
          dimensionValue(step, settings.base)]] : []
      }), 'No tokens are defined.'),
    })) },
    applying: { generated: [{ id: 'application', label: 'Apply dimensions in your system', source: 'Implementation guidance',
      ...docGuidance([
        'Copy the resolved measurements into your token store. Convert pixels to the logical units used by your system where necessary.',
        'Bind each interface role to its spacing, size or radius token. Preserve the links to named scale steps if your token store supports aliases.',
        'Test control hit areas, spacing with longer content and nested corners in context before releasing changes.',
      ]) }] },
  }
  const lastChange = history.find((version, index) =>
    changedDocSections(history[index + 1]?.settings.documentation, version.settings.documentation).some(entry => entry.id === (section ?? 'anatomy')))
  return <DocsTemplate name="Dimensions" route={route + '/docs'} section={section} defaultSection="anatomy"
    docs={settings.documentation ?? {}} starter={starter} content={content} downloadRef={downloadRef}
    lastChange={lastChange && formatHistoryDate(lastChange.savedAt)} historyHref={route + '/history'}
    onChange={documentation => onChange({ ...settings, documentation })} />
}

const historyGroups = ['Scale', 'Spacing', 'Size', 'Radius', 'Documentation']

function dimensionChanges(before: DimensionSettings | undefined, after: DimensionSettings): HistoryChange[] {
  const changes: HistoryChange[] = []
  function add(group: string, id: string, title: string, old: string | undefined, next: string | undefined, href: string) {
    if (old === next) return
    changes.push({ id: group + ':' + id, group, title, href, openLabel: 'Open ' + group,
      kind: old === undefined ? 'added' : next === undefined ? 'removed' : 'changed',
      before: old === undefined ? undefined : { label: old }, after: next === undefined ? undefined : { label: next } })
  }
  const scale = route + '/scale'
  add('Scale', 'base', 'Base unit', before && before.base + 'px', after.base + 'px', scale)
  for (const id of new Set([...(before?.steps ?? []), ...after.steps].map(step => step.id))) {
    const describe = (settings: DimensionSettings | undefined) => {
      const step = settings?.steps.find(step => step.id === id)
      if (step && settings) return `${step.name} · ${dimensionValue(step, settings.base)}px · ${step.lockedValue !== undefined ? 'Locked' : '×' + step.factor}`
    }
    add('Scale', 'step:' + id, 'Step ' + id, describe(before), describe(after), scale)
  }
  for (const kind of dimensionKinds) {
    const group = dimensionLabels[kind]
    const tab = route + '/' + group.toLowerCase()
    for (const token of new Set([...Object.keys(before?.mappings[kind] ?? {}), ...Object.keys(after.mappings[kind])])) {
      const describe = (settings: DimensionSettings | undefined) => {
        if (!settings) return
        const value = dimensionTokenValue(settings, kind, token)
        const step = settings.steps.find(step => step.id === settings.mappings[kind][token])
        if (value !== undefined && step) return `scale/${step.name} · ${value}px`
      }
      add(group, token, foundationTokenLabel(kind, token), describe(before), describe(after), tab + '/' + encodeURIComponent(token))
    }
    for (const name of new Set([...(before?.groups?.[kind] ?? []), ...(after.groups?.[kind] ?? [])])) {
      add(group, 'group:' + name, 'Group ' + name, before?.groups?.[kind]?.includes(name) ? name : undefined,
        after.groups?.[kind]?.includes(name) ? name : undefined, tab)
    }
  }
  for (const { id, title } of changedDocSections(before?.documentation, after.documentation)) {
    const describe = (settings: DimensionSettings | undefined) => settings && [
      docRequirements[docSectionRequirement(id, settings.documentation)],
      settings.documentation?.reviewed?.[id] && 'Review recorded',
      [...(settings.documentation?.written?.[id] ?? []), ...(settings.documentation?.generatedEdits?.[id] ?? [])]
        .map(block => block.label + '\n' + block.body).join('\n\n'),
    ].filter(Boolean).join('\n')
    add('Documentation', id, title, describe(before), describe(after), route + '/docs/' + id)
  }
  return changes
}

export function DimensionsPage({ workspace, view, section, titleRef, onSave, persistDraft }: {
  workspace: WorkspaceDraft; view: string | undefined; section: string | undefined; titleRef: Ref<HTMLHeadingElement>
  onSave: SaveWorkspace; persistDraft: boolean
}) {
  const { project, dimensionsSettings } = workspace
  const saved = useMemo(() => openDimensions(project.foundations, dimensionsSettings), [project.foundations, dimensionsSettings])
  const [draft, setDraft] = useState(() => {
    const stored = persistDraft && readDimensionsDraft(workspace)
    if (stored) {
      const recovered = recoverDimensionsDraft(stored, project.foundations)
      if (JSON.stringify(recovered) !== JSON.stringify(saved)) return recovered
    }
  })
  const [draftStored, setDraftStored] = useState(true)
  const [justSaved, setJustSaved] = useState(false)
  const [restore, setRestore] = useState<DimensionSettings>()
  const [publishTarget, setPublishTarget] = useState<{ version: DimensionVersion; label: string }>()
  const docsDownload = useRef<DocsDownload>(null)
  const undo = useRef<number | null>(null)
  const toast = useToast()
  const settings = draft ?? saved
  const history = workspace.dimensionsHistory ?? emptyHistory
  const published = publishedVersions(history)
  const activeRelease = published[0]
  const hasTokens = dimensionKinds.some(kind => Object.keys(saved.mappings[kind]).length > 0)
  const canSaveCurrent = hasTokens && JSON.stringify(saved) !== JSON.stringify(history[0]?.settings)
  const tab = tabs.find(tab => tab.id === view)?.id ?? 'scale'
  const kind = kinds[tab as keyof typeof kinds]
  const versions: HistoryVersion[] = history.map((version, index) => ({ id: version.savedAt,
    label: colourVersionLabel(index, history.length), status: version.publishedAt ? 'Published' : 'Saved',
    current: version === activeRelease, date: formatHistoryDate(version.publishedAt ?? version.savedAt) }))
  if (draft) {
    if (!history.length) versions.push({ id: 'baseline', label: 'Current workspace values', status: 'Saved' })
    versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })
  }
  const snapshot = (id: string | undefined) => id === 'workspace' ? draft : id === 'baseline' ? saved
    : history.find(version => version.savedAt === id)?.settings

  function setWorking(next: DimensionSettings | undefined) {
    if (undo.current !== null) {
      toast.dismiss(undo.current)
      undo.current = null
    }
    setDraft(next)
    setDraftStored(persistDraft && writeDimensionsDraft(workspace, next && { settings: next, baseline: resolveDimensions(saved) }))
    setJustSaved(false)
  }
  function discard() {
    const previous = draft
    setWorking(undefined)
    undo.current = toast.show({ tone: 'info', title: 'Dimensions changes discarded', showTimer: true,
      action: { label: 'Undo', onClick: () => setWorking(previous) } })
  }
  function save() {
    if (!draft && !canSaveCurrent) return
    const version = { savedAt: new Date().toISOString(), settings }
    if (!onSave({ ...workspace, dimensionsSettings: settings, dimensionsHistory: [version, ...history],
      project: { ...project, foundations: { ...project.foundations, ...resolveDimensions(settings) } } }, 'Dimensions version saved')) return
    setWorking(undefined)
    setJustSaved(true)
  }

  return <>
    <PageHeader title="Dimensions" id="workspace-home" titleRef={titleRef} description={descriptions[tab]!}
      ancestors={[{ label: 'Foundations', href: '#foundations' }]}
      status={draft ? <SaveStatus state="unsaved" draftStored={persistDraft ? draftStored : undefined} />
        : justSaved ? <SaveStatus state="saved" /> : undefined}
      editable={{
        discard: { onClick: discard, disabled: !draft, disabledReason: 'No unsaved changes to discard.' },
        download: tab === 'docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !activeRelease, disabledReason: 'Publish Dimensions before downloading.',
            onClick: () => { if (activeRelease) downloadFile('polaris-dimensions.ts', dimensionDownload(activeRelease.settings), 'text/plain') } },
        save: { onClick: save, disabled: !draft && !canSaveCurrent, disabledReason: 'No changes to save.' },
      }} tabs={{ items: tabs, active: tab, panelId, label: 'Dimensions views' }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + tab} tabIndex={0}>
      {tab === 'scale' && <VersionIssues dismissKey={workspace.name + ':dimensions:scale'} issues={dimensionVersionIssues(settings)} />}
      {tab === 'scale' && <DimensionScale key={section} target={section} settings={settings} project={project} onChange={setWorking} />}
      {kind && <DimensionMappings key={tab + (section ?? '')} kind={kind} target={section} settings={settings} project={project} onChange={setWorking} />}
      {tab === 'docs' && <DimensionsDocs settings={settings} section={section} downloadRef={docsDownload} history={history} onChange={setWorking} />}
      {tab === 'history' && <VersionHistory versions={versions} groups={historyGroups} preferDraft
        publishedIds={published.map(version => version.savedAt)} onPublish={(id, label) => {
          const version = history.find(entry => entry.savedAt === id)
          if (version && !version.publishedAt) setPublishTarget({ version, label })
        }} getChanges={(from, to) => {
        const current = snapshot(to)
        return current ? dimensionChanges(snapshot(from), current) : []
      }} onRestoreVersion={id => {
        const version = snapshot(id)
        if (!version) return
        if (draft) setRestore(version)
        else setWorking(version)
      }} />}
    </div>
    {publishTarget && <TypographyDialog title={`Publish ${publishTarget.label}?`}
      description="This version’s spacing, size, and radius tokens become available to design-system components, patterns, layouts, and exports." onClose={() => setPublishTarget(undefined)}>
      <VersionIssues issues={dimensionVersionIssues(publishTarget.version.settings)} />
      <footer className="type-dialog-actions">
        <button className="onboarding-button" type="button" onClick={() => setPublishTarget(undefined)}>Cancel</button>
        <button className="onboarding-button" type="button" data-primary="true" onClick={() => {
          const publishedAt = new Date().toISOString()
          if (onSave({ ...workspace, dimensionsHistory: history.map(version =>
            version === publishTarget.version ? { ...version, publishedAt } : version) }, 'Dimensions version published')) setPublishTarget(undefined)
        }}>Publish</button>
      </footer>
    </TypographyDialog>}
    {restore && <TypographyDialog title="Restore this Dimensions version?" description="The saved version will replace the current working draft."
      onClose={() => setRestore(undefined)}>
      <footer className="type-dialog-actions">
        <button className="onboarding-button" type="button" onClick={() => setRestore(undefined)}>Cancel</button>
        <button className="onboarding-button" type="button" data-primary="true" onClick={() => {
          const previous = draft
          setWorking(restore)
          setRestore(undefined)
          undo.current = toast.show({ tone: 'info', title: 'Dimensions version restored as a draft', showTimer: true,
            action: { label: 'Undo', onClick: () => setWorking(previous) } })
        }}>Restore as draft</button>
      </footer>
    </TypographyDialog>}
  </>
}

import { assetDependencyGraph, entityDependencyHref, foundationAssetId } from '../domain/asset-dependencies.ts'
import { useId, useMemo, useRef, useState, type Ref } from 'react'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { publishedVersions } from '../domain/foundation-publication.ts'
import type { HistoryChange } from '../domain/colour-history.ts'
import { flattenTypography, missingTypographyRoles, openTypography, reconcileTypographyWeights, typeFamily, typographyReactSource, type TypographyDesign, type TypographyVersion } from '../domain/typography.ts'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { readTypographyDraft, writeTypographyDraft, type SaveWorkspace } from './preview-session.ts'
import { useToast } from './toast.tsx'
import { TypographyDialog } from './typography-components.tsx'
import { TypographyDocs, typographyRoute } from './typography-docs.tsx'
import { TypographyFamilies } from './typography-families.tsx'
import { TypographyHistory, restoreTypographyChange } from './typography-history.tsx'
import { TypographyScale } from './typography-scale.tsx'
import { TypographyStyleEditor, TypographyStyles } from './typography-styles.tsx'
import type { DocsDownload } from './docs-template.tsx'
import { downloadFile } from './download-file.ts'
import { VersionIssues } from './version-issues.tsx'
import './typography.css'

const tabs = [{ id: 'styles', label: 'Styles' }, { id: 'scale', label: 'Scale preview' },
  { id: 'docs', label: 'Docs' }, { id: 'history', label: 'History' }].map(tab => ({ ...tab, href: typographyRoute + '/' + tab.id }))
const descriptions: Record<string, string> = {
  styles: 'Choose your families and assign their roles, then define type styles by category. Styles follow the family assigned to their category’s role.',
  scale: 'See every style at its actual size, the steps between headings and the readability checks. Edit values on the Styles tab.',
  docs: 'Edit the Typography documentation readers see in the Library. Generated sections follow Styles and Scale preview.',
  history: 'Compare versions of families, roles, styles and documentation. Restore a saved value to your working draft.',
}
const emptyHistory: readonly TypographyVersion[] = []

function typographyVersionIssues(design: TypographyDesign) {
  const missing = missingTypographyRoles(design)
  return [
    missing.length ? 'Assign a family to ' + missing.join(', ') + '.' : undefined,
    Object.keys(design.styles).some(id => !typeFamily(design, id)) ? 'Some styles have no font family.' : undefined,
    Object.values(design.settings.styleSettings).some(style => style?.previousWeight !== undefined)
      ? 'Review the changed weights in Styles.' : undefined,
  ]
}

export function TypographyPage({ workspace, view, section, titleRef, onSave, persistDraft }: {
  workspace: WorkspaceDraft; view: string | undefined; section: string | undefined
  titleRef: Ref<HTMLHeadingElement>; onSave: SaveWorkspace; persistDraft: boolean
}) {
  const saved = useMemo(() => openTypography(workspace.project.foundations.typography, workspace.typographySettings),
    [workspace.project.foundations.typography, workspace.typographySettings])
  const [draft, setDraft] = useState(() => persistDraft ? readTypographyDraft(workspace) : undefined)
  const [draftStored, setDraftStored] = useState(true)
  const [selected, setSelected] = useState<{ id: string; target: string | undefined }>()
  const [selectedFamily, setSelectedFamily] = useState<string>()
  const [publishTarget, setPublishTarget] = useState<{ version: TypographyVersion; label: string }>()
  const [restoreTarget, setRestoreTarget] = useState<TypographyDesign>()
  const [justSaved, setJustSaved] = useState(false)
  const undo = useRef<number | null>(null)
  const docsDownload = useRef<DocsDownload>(null)
  const panelId = useId()
  const toast = useToast()
  const design = draft ?? saved
  const history = workspace.typographyHistory ?? emptyHistory
  const published = publishedVersions(history)[0]
  const canSaveCurrent = Object.keys(saved.styles).length > 0 &&
    JSON.stringify(flattenTypography(saved)) !== JSON.stringify(history[0]?.styles)
  const tab = tabs.find(tab => tab.id === view)?.id ?? 'styles'
  const tokenTarget = tab === 'styles' ? Object.keys(design.styles).find(id => encodeURIComponent(id) === (view === 'styles' ? section : view)) : undefined
  const activeStyle = selected && selected.target === tokenTarget && design.styles[selected.id] ? selected.id : tokenTarget ?? Object.keys(design.styles)[0]
  const usage = useMemo(() => {
    if (tab !== 'styles' || !activeStyle) return []
    const graph = assetDependencyGraph(workspace.project)
    const links = new Map<string, { name: string; href: string }>()
    for (const { asset } of graph.usedBy(foundationAssetId('typography', activeStyle))) {
      if (asset.type === 'entity' && asset.exists) links.set(asset.entityId, {
        name: asset.name, href: entityDependencyHref(asset.kind, asset.entityId),
      })
    }
    return [...links.values()]
  }, [workspace.project, activeStyle, tab])

  function setWorking(next: TypographyDesign | undefined) {
    if (undo.current !== null) { toast.dismiss(undo.current); undo.current = null }
    setDraft(next)
    setDraftStored(persistDraft && writeTypographyDraft(workspace, next))
    setJustSaved(false)
  }
  function update(next: TypographyDesign) {
    setWorking(reconcileTypographyWeights(design, next))
  }
  function selectStyle(id: string) {
    setSelected({ id, target: tokenTarget })
    if (matchMedia('(width < 1000px)').matches) requestAnimationFrame(() => document.getElementById('typography-style-editor')?.focus())
  }
  function removeFamily(next: TypographyDesign, name: string) {
    const previous = draft
    setWorking(next)
    if (selectedFamily === name) setSelectedFamily(undefined)
    undo.current = toast.show({ tone: 'info', title: name + ' removed from the draft', showTimer: true,
      action: { label: 'Undo', onClick: () => setWorking(previous) } })
  }
  function discard() {
    const previous = draft
    setWorking(undefined)
    undo.current = toast.show({ tone: 'info', title: 'Typography changes discarded', showTimer: true,
      action: { label: 'Undo', onClick: () => setWorking(previous) } })
  }
  function save() {
    if (!draft && !canSaveCurrent) return
    const styles = flattenTypography(design)
    const version = { ...design, styles, savedAt: new Date().toISOString() }
    if (!onSave({ ...workspace, project: { ...workspace.project, foundations: { ...workspace.project.foundations, typography: styles } },
      typographySettings: design.settings, typographyHistory: [version, ...history] }, 'Typography version saved')) return
    setWorking(undefined)
    setJustSaved(true)
  }
  function publish() {
    if (!publishTarget) return
    const publishedAt = new Date().toISOString()
    if (onSave({ ...workspace, typographyHistory: history.map(version => version.savedAt === publishTarget.version.savedAt
      ? { ...version, publishedAt } : version) }, publishTarget.label + ' published')) setPublishTarget(undefined)
  }
  function restore(next: TypographyDesign, change?: HistoryChange) {
    if (change) setWorking(restoreTypographyChange(design, next, change))
    else if (draft) { setRestoreTarget(next); return }
    else setWorking({ styles: next.styles, settings: next.settings })
    toast.show({ tone: 'info', title: 'Restored to the Typography draft' })
  }
  const storageStatus = persistDraft ? draftStored : undefined
  return <>
    <PageHeader title="Typography" id="workspace-home" titleRef={titleRef} description={descriptions[tab]!}
      ancestors={[{ label: 'Foundations', href: '#foundations' }]}
      status={draft ? <SaveStatus state="unsaved" draftStored={storageStatus} /> : justSaved ? <SaveStatus state="saved" /> : undefined}
      editable={{
        save: { onClick: save, disabled: !draft && !canSaveCurrent, disabledReason: 'No changes to save.' },
        discard: { onClick: discard, disabled: !draft, disabledReason: 'No unsaved changes to discard.' },
        download: tab === 'docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !published,
            disabledReason: 'Publish Typography before downloading.',
            onClick: () => { if (published) downloadFile('polaris-typography.ts', typographyReactSource(published), 'text/plain') } },
      }}
      tabs={{ items: tabs, active: tab, panelId, label: 'Typography views' }} />
    <div id={panelId} role="tabpanel" aria-labelledby={panelId + '-' + tab} tabIndex={0}>
      {tab === 'styles' && <VersionIssues dismissKey={workspace.name + ':typography:styles'} issues={typographyVersionIssues(design)} />}
      {tab === 'styles' && <div className="type-styles-layout">
        <TypographyFamilies design={design} selected={selectedFamily} onSelect={setSelectedFamily} onChange={update}
          onDelete={removeFamily} />
        <TypographyStyles key={tokenTarget} design={design} saved={saved} selected={activeStyle} selectedFamily={selectedFamily}
          onSelect={selectStyle} onChange={update} />
        <TypographyStyleEditor key={activeStyle} design={design} id={activeStyle} usage={usage} onChange={update} />
      </div>}
      {tab === 'scale' && <TypographyScale design={design} />}
      {tab === 'docs' && <TypographyDocs design={design} section={section} lastChange={history[0]?.savedAt} downloadRef={docsDownload}
        onChange={documentation => update({ ...design, settings: { ...design.settings, documentation } })} />}
      {tab === 'history' && <TypographyHistory entries={history} draft={draft}
        onPublish={(version, label) => setPublishTarget({ version, label })} onRestore={restore} />}
    </div>
    {publishTarget && <TypographyDialog title={'Publish ' + publishTarget.label + '?'} onClose={() => setPublishTarget(undefined)}
      description="This version’s styles become available to design-system components, patterns, layouts, and exports. Its documentation appears in the Library.">
      <VersionIssues issues={typographyVersionIssues(publishTarget.version)} />
      <footer className="type-dialog-actions"><button type="button" className="onboarding-button" onClick={() => setPublishTarget(undefined)}>Cancel</button>
        <button type="button" className="onboarding-button" data-primary="true" onClick={publish}>Publish version</button></footer>
    </TypographyDialog>}
    {restoreTarget && <TypographyDialog title="Restore this Typography version?" onClose={() => setRestoreTarget(undefined)}
      description="Restoring replaces the current Typography draft. Save the restored draft to make it a version.">
      <footer className="type-dialog-actions"><button type="button" className="onboarding-button" onClick={() => setRestoreTarget(undefined)}>Cancel</button>
        <button type="button" className="onboarding-button" data-primary="true" onClick={() => {
          const previous = draft
          setWorking({ styles: restoreTarget.styles, settings: restoreTarget.settings })
          setRestoreTarget(undefined)
          undo.current = toast.show({ tone: 'info', title: 'Restored to the Typography draft', showTimer: true,
            action: { label: 'Undo', onClick: () => setWorking(previous) } })
        }}>Restore as draft</button></footer>
    </TypographyDialog>}
  </>
}

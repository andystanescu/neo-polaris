import { useId, useRef, useState, type Ref } from 'react'
import { brandLogo, brandingIssues, brandingReactSource, brandingRoute, brandingTokens, emptyBranding, logoModes, logoPaints, resolvedLogoPaints,
  suggestLogoToken, type Branding, type BrandingVersion, type LogoAsset, type LogoTokens } from '../domain/branding.ts'
import { colourVersionLabel, type HistoryChange } from '../domain/colour-history.ts'
import { changedDocSections } from '../domain/documentation.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { publishedVersions } from '../domain/foundation-publication.ts'
import { logoAssetData, logoDataUrl, padSmallLogo, readLogoAsset, storeLogoAsset } from './branding-assets.ts'
import { BrandingLogoPanels, type LogoSlot } from './branding-logo-panels.tsx'
import { BrandingDocs } from './branding-docs.tsx'
import { downloadPublishedFavicon } from './favicon-download.ts'
import type { DocsDownload } from './docs-template.tsx'
import { downloadFile } from './download-file.ts'
import { formatHistoryDate, type HistoryVersion } from './history-components.tsx'
import { PageHeader, SaveStatus } from './page-header.tsx'
import { readBrandingDraft, writeBrandingDraft, type SaveWorkspace } from './preview-session.ts'
import { TypographyDialog } from './typography-components.tsx'
import { VersionHistory } from './version-history.tsx'
import { VersionIssues } from './version-issues.tsx'
import type { FoundationRelease } from './component-editor-controls.tsx'
import { useTheme } from './theme.ts'

const tabs = [
  { id: 'logo', label: 'Logos', href: brandingRoute },
  { id: 'docs', label: 'Docs', href: brandingRoute + '/docs' },
  { id: 'history', label: 'History', href: brandingRoute + '/history' },
]

function brandingChanges(before: Branding, after: Branding): HistoryChange[] {
  const attributes = [
    ['name', 'Logo name', before.name, after.name],
    ['alt', 'Alternative text', before.alt, after.alt],
    ['width', 'Display width', before.width, after.width],
    ['clear-space', 'Clear space', before.clearSpace, after.clearSpace],
  ] as const
  const changes: HistoryChange[] = attributes.flatMap(([id, title, previous, next]) => {
    if (previous === next) return []
    const describe = (value: string | number | null) => ({ label: typeof value === 'number' ? value + ' px' : value || 'Unset' })
    return [{ id, title, group: 'Logo attributes', kind: 'changed', before: describe(previous), after: describe(next) }]
  })
  for (const [id, label, previous, next] of [
    ['full', 'Full logo', before.artwork.light, after.artwork.light],
    ['small', 'Small logo', before.small, after.small],
    ['dark', 'Dark logo override', before.artwork.dark, after.artwork.dark],
  ] as const) {
    if (previous?.id === next?.id && previous?.filename === next?.filename) continue
    const describe = (asset: typeof previous) => asset ? { label: `${asset.filename} · ${asset.width} × ${asset.height}` } : undefined
    changes.push({ id, title: label, group: 'Logo files and colours', kind: !previous ? 'added' : !next ? 'removed' : 'changed',
      before: describe(previous), after: describe(next), href: brandingRoute, openLabel: 'Open in Logos' })
  }
  for (const hex of new Set([...Object.keys(before.matches ?? {}), ...Object.keys(after.matches ?? {})])) {
    const previous = before.matches?.[hex], next = after.matches?.[hex]
    if (JSON.stringify(previous) === JSON.stringify(next)) continue
    const describe = (match: typeof previous) => match ? { label: match === 'fixed' ? 'Fixed colour' : match.token } : undefined
    changes.push({ id: 'paint:' + hex, title: hex, group: 'Logo files and colours', kind: !previous ? 'added' : !next ? 'removed' : 'changed',
      before: describe(previous), after: describe(next), href: brandingRoute, openLabel: 'Open in Logos' })
  }
  for (const { id, title } of changedDocSections(before.documentation, after.documentation)) {
    const summary = (docs: Branding['documentation']) => ({ label: [
      docs?.requirements?.[id], ...[...(docs?.written?.[id] ?? []), ...(docs?.generatedEdits?.[id] ?? [])].map(block => block.label + '\n' + block.body),
    ].filter(Boolean).join('\n\n') || 'No edits' })
    changes.push({ id: 'docs:' + id, title, group: 'Documentation', kind: 'changed',
      before: summary(before.documentation), after: summary(after.documentation), href: brandingRoute + '/docs/' + id, openLabel: 'Open in Docs' })
  }
  return changes
}

async function downloadBranding(branding: Branding, tokens: LogoTokens) {
  const render = async (small: boolean) => Object.fromEntries(await Promise.all(logoModes.flatMap(({ id }) => {
    const asset = small ? branding.small : brandLogo(branding, id)
    if (!asset) return []
    return [logoAssetData(asset, resolvedLogoPaints(branding, tokens, id)).then(src => (
      [id, { src, width: asset.width, height: asset.height }] as const
    ))]
  })))
  const [artwork, marks] = await Promise.all([render(false), render(true)])
  downloadFile('BrandLogo.jsx', brandingReactSource(branding, artwork, marks), 'text/plain')
}

export function BrandingPage({ workspace, release, view, section, onSave, titleRef, persistDraft }: {
  workspace: WorkspaceDraft; release: FoundationRelease; view: string | undefined; section: string | undefined; onSave: SaveWorkspace
  titleRef: Ref<HTMLHeadingElement>; persistDraft: boolean
}) {
  const [draft, setDraft] = useState(() => persistDraft ? readBrandingDraft(workspace) : undefined)
  const [draftStored, setDraftStored] = useState(true)
  const [notice, setNotice] = useState<{ tab: 'logo' | 'history'; message: string }>()
  const [padding, setPadding] = useState(false)
  const [paddingError, setPaddingError] = useState('')
  const [downloadingFavicon, setDownloadingFavicon] = useState(false)
  const [pending, setPending] = useState<{ version: BrandingVersion; label: string; action: 'publish' | 'restore' }>()
  const id = useId()
  const docsDownload = useRef<DocsDownload>(null)
  const mode = useTheme()
  const tokens = brandingTokens(release.project.foundations.colours, release.bindings)
  const history = workspace.brandingHistory ?? []
  const published = publishedVersions(history)
  const saved = history[0]?.branding ?? emptyBranding
  const current = draft ?? saved
  const latest = useRef(current)
  latest.current = current
  const tab = view === 'history' || view === 'docs' ? view : 'logo'
  const versions: HistoryVersion[] = history.map((version, index) => ({
    id: version.savedAt, label: colourVersionLabel(index, history.length),
    status: version.publishedAt ? 'Published' : 'Saved', date: formatHistoryDate(version.publishedAt ?? version.savedAt),
    current: published[0] === version,
  }))
  if (draft) versions.unshift({ id: 'workspace', label: 'Working draft', status: 'Unsaved' })

  function updateDraft(next?: Branding) {
    latest.current = next ?? saved
    setDraft(next)
    if (persistDraft) setDraftStored(writeBrandingDraft(workspace, next))
  }
  function edit(change: Partial<Branding>) {
    const next = { ...latest.current, ...change }
    updateDraft(brandingChanges(saved, next).length ? next : undefined)
  }
  function saveVersion() {
    const version = { savedAt: new Date().toISOString(), branding: latest.current }
    if (!onSave({ ...workspace, brandingHistory: [version, ...history] }, 'Branding version saved')) return false
    updateDraft()
    latest.current = version.branding
    return true
  }
  function changeArtwork(slot: LogoSlot, asset?: LogoAsset) {
    const previous = latest.current
    const artwork = { ...previous.artwork }
    if (slot === 'full') {
      if (asset) artwork.light = asset
      else delete artwork.light
    }
    const next = { artwork, small: slot === 'small' ? asset : previous.small }
    const paints = logoPaints({ ...previous, ...next })
    const matches = Object.fromEntries(Object.entries(previous.matches ?? {}).filter(([hex]) => paints.has(hex)))
    for (const hex of paints.keys()) {
      if (matches[hex]) continue
      const suggestion = suggestLogoToken(hex, tokens)
      if (suggestion?.distance === 0) matches[hex] = { token: suggestion.token, automatic: true }
    }
    edit({ ...next, matches })
  }
  async function upload(slot: LogoSlot, files: readonly File[], signal: AbortSignal) {
    if (files.length !== 1 || !files[0]) throw new Error('Choose one SVG per logo.')
    const asset = await storeLogoAsset(files[0], signal)
    signal.throwIfAborted()
    if (slot === 'small') setPaddingError('')
    changeArtwork(slot, asset)
  }
  async function pad() {
    const asset = latest.current.small
    if (!asset || padding) return
    setPadding(true)
    setPaddingError('')
    try {
      const padded = await padSmallLogo(asset)
      if (latest.current.small === asset) changeArtwork('small', padded)
    } catch (error) { setPaddingError(error instanceof Error ? error.message : 'Could not make the logo square.') }
    finally { setPadding(false) }
  }
  async function downloadOriginal(asset: LogoAsset) {
    setNotice(undefined)
    try {
      const file = await readLogoAsset(asset)
      if (!file) throw new Error('Logo artwork unavailable in this browser.')
      const link = document.createElement('a')
      link.href = await logoDataUrl(file)
      link.download = asset.filename
      link.click()
    } catch (error) { setNotice({ tab: 'logo', message: error instanceof Error ? error.message : 'Could not download the logo.' }) }
  }
  async function downloadFavicon() {
    if (!release.branding?.branding.small || downloadingFavicon) return
    setNotice(undefined)
    setDownloadingFavicon(true)
    try { await downloadPublishedFavicon(release.branding.branding, tokens) }
    catch (error) { setNotice({ tab: 'logo', message: error instanceof Error ? error.message : 'Could not download the favicon files.' }) }
    finally { setDownloadingFavicon(false) }
  }
  function showDialog(key: string, action: 'publish' | 'restore') {
    const index = history.findIndex(version => version.savedAt === key)
    const version = history[index]
    if (version) setPending({ version, action, label: colourVersionLabel(index, history.length) })
  }
  function restore(saveDraft: boolean) {
    if (!pending || (saveDraft && !saveVersion())) return
    updateDraft(pending.version.branding)
    setPending(undefined)
    window.location.hash = brandingRoute
  }
  function snapshot(key?: string) {
    return key === 'workspace' ? current : history.find(version => version.savedAt === key)?.branding ?? emptyBranding
  }

  return <>
    <PageHeader title="Branding" id="workspace-home" titleRef={titleRef}
      description={tab === 'logo' ? 'Upload a full logo and a small logo as SVG files. Match their colours to Polaris tokens so the artwork follows light and dark mode.'
        : tab === 'docs' ? 'Document which logo to use, where it appears and how its colours are resolved.'
          : 'Compare logo files, colour mappings and documentation across saved and published versions.'}
      ancestors={[{ label: 'Foundations', href: '#foundations' }]}
      tabs={{ items: tabs, active: tab, panelId: id, label: 'Branding views' }}
      status={draft ? <SaveStatus state="unsaved" draftStored={persistDraft ? draftStored : undefined} /> : undefined}
      editable={{
        discard: { onClick: () => updateDraft(), disabled: !draft, disabledReason: 'No unsaved changes to discard.' },
        download: tab === 'docs' ? { label: 'Download Markdown', onClick: () => docsDownload.current?.download() }
          : { label: 'Download React', disabled: !published[0], disabledReason: 'Publish a version before downloading.', onClick: () => {
          if (!published[0]) return
          setNotice(undefined)
          void downloadBranding(published[0].branding, tokens).catch(error =>
            setNotice({ tab, message: error instanceof Error ? error.message : 'Could not download the logo.' }))
        } },
        save: { label: 'Save version', onClick: saveVersion, disabled: !draft, disabledReason: 'No changes to save.' },
      }} />
    <div id={id} role="tabpanel" aria-labelledby={id + '-' + tab} tabIndex={0}>
      {notice?.tab === tab && <VersionIssues issues={[notice.message]} onDismiss={() => setNotice(undefined)} />}
      {tab === 'history' ? <VersionHistory versions={versions} groups={['Logo files and colours', 'Logo attributes', 'Documentation']} preferDraft
        versionsDescription="Working changes compare with the latest saved version. Publish a version to make that artwork available for export."
        publishedIds={published.map(version => version.savedAt)}
        getChanges={(from, to) => brandingChanges(snapshot(from), snapshot(to))}
        onPublish={key => showDialog(key, 'publish')} onRestoreVersion={key => showDialog(key, 'restore')} />
        : tab === 'docs' ? <BrandingDocs branding={current} tokens={tokens} section={section} downloadRef={docsDownload}
          onChange={documentation => edit({ documentation })} />
        : <BrandingLogoPanels branding={current} tokens={tokens} name={workspace.name} mode={mode}
          onEdit={edit} onUpload={upload} onRemove={changeArtwork} onDownload={asset => { void downloadOriginal(asset) }}
          faviconDownload={{ available: Boolean(release.branding?.branding.small), busy: downloadingFavicon, onDownload: () => { void downloadFavicon() } }}
          onPad={() => { void pad() }} padBusy={padding} paddingError={paddingError} />}
    </div>
    {pending && <TypographyDialog title={(pending.action === 'publish' ? 'Publish ' : 'Restore ') + pending.label + '?'}
      description={pending.action === 'publish' ? 'This version becomes the source for Branding exports and published documentation.'
        : draft ? 'Save or discard the current changes before restoring this version as a draft.' : 'Restore this version as a working draft.'}
      onClose={() => setPending(undefined)}>
      {pending.action === 'publish' && <VersionIssues issues={brandingIssues(pending.version.branding)} />}
      <footer className="type-dialog-actions">
        <button type="button" className="onboarding-button" onClick={() => setPending(undefined)}>Cancel</button>
        {pending.action === 'publish' ? <button type="button" className="onboarding-button" data-primary="true" onClick={() => {
          const records = history.map(version => version === pending.version ? { ...version, publishedAt: new Date().toISOString() } : version)
          if (onSave({ ...workspace, brandingHistory: records }, 'Branding version published')) setPending(undefined)
        }}>Publish</button> : <>
          {draft && <button type="button" className="onboarding-button" onClick={() => restore(false)}>Discard and restore</button>}
          <button type="button" className="onboarding-button" data-primary="true" onClick={() => restore(Boolean(draft))}>
            {draft ? 'Save and restore' : 'Restore as draft'}
          </button>
        </>}
      </footer>
    </TypographyDialog>}
  </>
}

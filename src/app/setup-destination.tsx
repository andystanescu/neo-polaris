import { useRef, useState, type FormEvent, type Ref } from 'react'
import { saveFirstSystemVersion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import { emptyWorkspaceProject } from '../domain/workspace-import.ts'
import { publishedFoundationState } from '../domain/foundation-publication.ts'
import { workspaceReactDownload } from '../domain/react-export.ts'
import type { SetupAction } from './first-time-setup-panel.tsx'
import { TextInput } from './form-fields.tsx'
import type { SaveWorkspace } from './preview-session.ts'
import { PageHeader } from './page-header.tsx'
import { downloadReact } from './download-file.ts'

export function SetupDestination({ item, workspace, onSave, titleRef, afterSave = '#home' }: {
  item: SetupAction; workspace?: WorkspaceDraft | undefined; onSave: SaveWorkspace; titleRef: Ref<HTMLHeadingElement>
  afterSave?: string | undefined
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const needsIdentity = !workspace || item.id === 'workspace'
  const version = workspace?.firstSystemVersion
  const complete = item.id === 'firstVersion' && Boolean(version)
  const release = workspace && publishedFoundationState(workspace)
  const published = release?.project.foundations
  const downloadReady = Boolean(published && Object.values(published).some(group => Object.keys(group).length))
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || complete) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    let draft: WorkspaceDraft = { ...workspace, name: needsIdentity ? field('name') : workspace!.name,
      madeBy: needsIdentity ? field('author') : workspace!.madeBy, project: workspace?.project ?? emptyWorkspaceProject }
    setError('')
    setSaving(true)
    try {
      if (item.id === 'firstVersion') draft = saveFirstSystemVersion(draft)
      if (onSave(draft, item.id === 'firstVersion' ? 'First system version saved' : 'Workspace details saved')) {
        window.location.hash = afterSave
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The step could not be saved.')
    } finally { setSaving(false) }
  }
  return <>
  <PageHeader title={item.title} id="workspace-home" titleRef={titleRef} ancestors={[{ label: 'Home', href: '#home' }]}
    {...(!complete ? { editable: {
      discard: { onClick: () => { form.current?.reset(); setError(''); setDirty(false) }, disabled: !dirty || saving,
        disabledReason: saving ? 'The setup step is being saved.' : 'No unsaved changes to discard.' },
      download: { label: 'Download React', onClick: () => {
        if (release) downloadReact(workspaceReactDownload(item.id, release.project.foundations, release.bindings, release.typography?.settings))
      }, disabled: !downloadReady, disabledReason: 'Publish the foundation before downloading.' },
      save: { onClick: () => form.current?.requestSubmit(), disabled: saving, disabledReason: 'The setup step is being saved.' },
    } } : {})} />
  <form ref={form} className="onboarding-panel" onChange={() => setDirty(true)} onSubmit={submit}>
    {needsIdentity && <><TextInput name="name" label="Workspace name" required pattern={'.*\\S.*'} defaultValue={workspace?.name} error={undefined} />
      <TextInput name="author" label="Author" required pattern={'.*\\S.*'} defaultValue={workspace?.madeBy} error={undefined} /></>}
    {item.id === 'firstVersion' && <p>{version ? 'First version saved on ' + new Date(version.savedAt).toLocaleDateString()
      : 'Save a snapshot of the system as it stands today.'}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="onboarding-actions"><a href="#home">Back to Home</a>
      {!complete && <button type="submit" hidden disabled={saving}>Save</button>}</div>
  </form></>
}

import { useRef, useState, type FormEvent, type Ref } from 'react'
import { saveFirstSystemVersion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import { emptyWorkspaceProject } from '../domain/workspace-import.ts'
import { publishedFoundationState } from '../domain/foundation-publication.ts'
import { workspaceReactDownload } from '../domain/react-export.ts'
import type { SetupItem } from './first-time-setup-panel.tsx'
import { NumberInput, TextInput } from './form-fields.tsx'
import type { SaveWorkspace } from './preview-session.ts'
import { PageHeader } from './page-header.tsx'
import { downloadReact } from './download-file.ts'

export function SetupDestination({ item, workspace, onSave, titleRef }: {
  item: SetupItem; workspace?: WorkspaceDraft | undefined; onSave: SaveWorkspace; titleRef: Ref<HTMLHeadingElement>
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const needsIdentity = !workspace || item.id === 'workspace'
  const version = workspace?.firstSystemVersion
  const complete = item.id === 'firstVersion' && Boolean(version)
  const foundations = workspace?.project.foundations ?? emptyWorkspaceProject.foundations
  const release = workspace && publishedFoundationState(workspace)
  const published = release?.project.foundations
  const downloadReady = Boolean(published && (item.id === 'dimensions' ? release?.dimensions : item.id === 'typography'
    ? release?.typography : item.id === 'colours' ? release?.colour : item.id === 'icons'
      ? Object.keys(published.icons ?? {}).length : Object.values(published).some(group => Object.keys(group).length)))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || complete) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    const key = field('key')
    let draft: WorkspaceDraft = { ...workspace, name: needsIdentity ? field('name') : workspace!.name,
      madeBy: needsIdentity ? field('author') : workspace!.madeBy, project: workspace?.project ?? emptyWorkspaceProject }
    setError('')
    setSaving(true)
    try {
      let next = foundations
      switch (item.id) {
        case 'colours': next = { ...next, colours: { ...next.colours, [`colour.${key}`]: field('colour') } }; break
        case 'typography': next = { ...next, typography: { ...next.typography, [key]: { fontFamily: field('family') } } }; break
        case 'dimensions': next = { ...next, spacing: { ...next.spacing, [`spacing.${key}`]: Number(field('spacing')) },
          sizes: { ...next.sizes, [`size.${key}`]: Number(field('size')) },
          radii: { ...next.radii, [`radius.${key}`]: Number(field('radius')) } }; break
        case 'icons': {
          const file = data.get('icon')
          if (!(file instanceof File)) throw new Error('Choose an SVG file.')
          const svg = await file.text()
          const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
          if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error('Choose a valid SVG file.')
          next = { ...next, icons: { ...next.icons, [file.name]: svg } }
          break
        }
        case 'firstVersion': draft = saveFirstSystemVersion(draft); break
      }
      if (onSave({ ...draft, project: { ...draft.project, foundations: next } },
        item.id === 'firstVersion' ? 'First system version saved' : item.id === 'workspace' ? 'Workspace details saved' : 'Foundation tokens saved')) {
        window.location.hash = 'home'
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
    {['colours', 'typography', 'dimensions'].includes(item.id) &&
      <TextInput name="key" label="Token name" required pattern={'.*\\S.*'} error={undefined} />}
    {item.id === 'colours' && <TextInput name="colour" label="Colour" type="color" required error={undefined} />}
    {item.id === 'typography' && <TextInput name="family" label="Font family" required pattern={'.*\\S.*'} error={undefined} />}
    {item.id === 'dimensions' && ['Spacing', 'Size', 'Radius'].map(label =>
      <NumberInput key={label} name={label.toLowerCase()} label={label} unit="px" min={0} required error={undefined}
        onValueChange={() => setDirty(true)} />)}
    {item.id === 'icons' && <TextInput name="icon" label="SVG icon" type="file" accept=".svg,image/svg+xml" required error={undefined} />}
    {item.id === 'firstVersion' && <p>{version ? 'First version saved on ' + new Date(version.savedAt).toLocaleDateString()
      : 'Save a snapshot of the system as it stands today.'}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="onboarding-actions"><a href="#home">Back to Home</a>
      {!complete && <button type="submit" hidden disabled={saving}>Save</button>}</div>
  </form></>
}

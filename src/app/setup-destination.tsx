import { useState, type FormEvent } from 'react'
import { saveFirstSystemVersion, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import { emptyWorkspaceProject } from '../domain/workspace-import.ts'
import type { SetupItem } from './first-time-setup-panel.tsx'
import { TextInput } from './form-fields.tsx'
import type { SaveWorkspace } from './preview-session.ts'

export function SetupDestination({ item, workspace, onSave }: {
  item: SetupItem; workspace?: WorkspaceDraft | undefined; onSave: SaveWorkspace
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const needsIdentity = !workspace || item.id === 'workspace'
  const version = workspace?.firstSystemVersion
  const foundations = workspace?.project.foundations ?? emptyWorkspaceProject.foundations
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
      onSave({ ...draft, project: { ...draft.project, foundations: next } },
        item.id === 'firstVersion' ? 'First system version saved' : item.id === 'workspace' ? 'Workspace details saved' : 'Foundation tokens saved')
      window.location.hash = 'home'
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The step could not be saved.')
    } finally { setSaving(false) }
  }
  return <form className="onboarding-panel" onSubmit={submit}>
    {needsIdentity && <><TextInput name="name" label="Workspace name" required pattern={'.*\\S.*'} defaultValue={workspace?.name} error={undefined} />
      <TextInput name="author" label="Author" required pattern={'.*\\S.*'} defaultValue={workspace?.madeBy} error={undefined} /></>}
    {['colours', 'typography', 'dimensions'].includes(item.id) &&
      <TextInput name="key" label="Token name" required pattern={'.*\\S.*'} error={undefined} />}
    {item.id === 'colours' && <TextInput name="colour" label="Colour" type="color" required error={undefined} />}
    {item.id === 'typography' && <TextInput name="family" label="Font family" required pattern={'.*\\S.*'} error={undefined} />}
    {item.id === 'dimensions' && ['Spacing', 'Size', 'Radius'].map(label =>
      <TextInput key={label} name={label.toLowerCase()} label={label + ' (px)'} type="number" min="0" step="any" required error={undefined} />)}
    {item.id === 'icons' && <TextInput name="icon" label="SVG icon" type="file" accept=".svg,image/svg+xml" required error={undefined} />}
    {item.id === 'firstVersion' && <p>{version ? 'First version saved on ' + new Date(version.savedAt).toLocaleDateString()
      : 'Save a snapshot of the system as it stands today.'}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="onboarding-actions"><a href="#home">Back to Home</a>
      {!(item.id === 'firstVersion' && version) && <button type="submit" disabled={saving} className="onboarding-button" data-primary="true">Save</button>}</div>
  </form>
}

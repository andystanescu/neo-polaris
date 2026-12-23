import { useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { lockedShadeTokens } from '../domain/colours.ts'
import { prepareFigmaImport, type FigmaSnapshot } from '../domain/figma-import.ts'
import { prepareFigmaLibraryImport, type FigmaLibrarySnapshot } from '../domain/figma-library.ts'
import { parseFigmaLink } from '../domain/figma-link.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import { readColourDraft, type SaveWorkspace } from './preview-session.ts'
import { rebaseColourDraftAfterImport, reconcileJsonTokenFiles, type ReviewedJsonFile, type ReviewedJsonImport } from '../domain/workspace-import.ts'
import { JsonFileUpload } from './json-file-upload.tsx'
import { RadioButton, RadioButtonGroup } from './radio-button.tsx'
import { TextInput } from './form-fields.tsx'
import { FigmaImportReport } from './figma-import-report.tsx'
import './workspace-import-dialog.css'

type ImportPath = 'file' | 'link'

export function WorkspaceImportDialog({ dialogRef, workspace, initialFiles, onUpload, onImport }: {
  dialogRef: RefObject<HTMLDialogElement | null>; workspace: WorkspaceDraft
  initialFiles: ReviewedJsonFile[] | undefined
  onUpload: (reviewed: ReviewedJsonImport) => void; onImport: SaveWorkspace
}) {
  const title = useId()
  const [uploadSession, setUploadSession] = useState(0)
  const [files, setFiles] = useState<ReviewedJsonFile[]>(initialFiles ?? [])
  const [reading, setReading] = useState(false)
  const [path, setPath] = useState<ImportPath>('file')
  const [link, setLink] = useState('')
  const [error, setError] = useState<string>()
  const [snapshot, setSnapshot] = useState<FigmaSnapshot | FigmaLibrarySnapshot>()
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController>(null)
  const library = snapshot && 'entries' in snapshot ? snapshot : undefined
  const prepared = snapshot ? 'entries' in snapshot
    ? prepareFigmaLibraryImport(workspace.project, snapshot, workspace.semanticColourBindings ?? {})
    : prepareFigmaImport(workspace.project, snapshot, workspace.semanticColourBindings) : undefined
  const hasDrafts = Boolean(prepared && (prepared.report.tokens || prepared.report.components || prepared.report.patterns || prepared.report.layouts))

  function reset() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setSnapshot(undefined)
    setError(undefined)
  }

  async function readLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (path !== 'link' || busy || prepared) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError(undefined)
    try {
      const source = parseFigmaLink(link)
      const { polarisFigmaLibrary } = await import('../fixtures/polaris-figma-library.ts')
      if (source.key === polarisFigmaLibrary.key && source.nodeId === polarisFigmaLibrary.nodeId) {
        if (!controller.signal.aborted) setSnapshot(polarisFigmaLibrary)
        return
      }
      if (import.meta.env.MODE === 'pages') {
        throw new Error('Live Figma links require the local Polaris preview. Upload a JSON file here to import tokens.')
      }
      const response = await fetch('/api/import/figma', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link }), signal: controller.signal,
      })
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Restart the local Polaris preview to enable Figma import.')
      }
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Figma import failed.')
      prepareFigmaImport(workspace.project, result, workspace.semanticColourBindings)
      if (!controller.signal.aborted) setSnapshot(result)
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Figma import failed.')
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }

  return <dialog ref={dialogRef} className="workspace-import-dialog" aria-labelledby={title}
    onClose={() => { reset(); setPath('file'); setLink(''); setFiles([]); setReading(false); setUploadSession(value => value + 1) }}>
    <form onSubmit={readLink}>
      <h2 id={title}>Import into Polaris</h2>
      <RadioButtonGroup legend="Import source">
        <RadioButton name="import-path" value="file" checked={path === 'file'} label="Upload a file"
          onChange={() => { reset(); setPath('file') }} autoFocus />
        <RadioButton name="import-path" value="link" checked={path === 'link'} label="Use a link"
          onChange={() => { setReading(false); setPath('link') }} />
      </RadioButtonGroup>
      {path === 'file' ? <JsonFileUpload key={uploadSession} files={files} onChange={setFiles} onReadingChange={setReading}
        existingFoundations={workspace.project.foundations} existingBindings={workspace.semanticColourBindings} /> : <>
        <TextInput type="url" label="Figma file or component link" name="figma-link" required value={link}
          onChange={event => { reset(); setLink(event.currentTarget.value) }} error={error}
          helper="Paste a link to a Figma design file or a specific node." />
        {busy && <p role="status">Reading Figma…</p>}
        {prepared && <FigmaImportReport report={prepared.report} />}
      </>}
      {path === 'file' && !!workspace.pendingImportAssets?.length && <details>
        <summary>Artwork to add later ({workspace.pendingImportAssets.length})</summary>
        <ul>{workspace.pendingImportAssets.map(path => <li key={path}>{path}</li>)}</ul>
      </details>}
      <div className="workspace-import-actions">
        <button className="onboarding-button" type="button" onClick={event => event.currentTarget.closest('dialog')?.close()}>Cancel</button>
        {path === 'file' ? <button className="onboarding-button" data-primary="true" type="button" disabled={reading || !files.length}
          onClick={() => {
            const result = reconcileJsonTokenFiles(files, workspace.project.foundations.colours, workspace.colourLocks, workspace.project.foundations)
            dialogRef.current?.close()
            onUpload({ files, result })
          }}>Review files</button> : prepared ?
          <button className="onboarding-button" data-primary="true" type="button" onClick={event => {
            if (library) {
              if (!hasDrafts) { dialogRef.current?.close(); return }
              const next = { ...workspace, project: prepared.project, figmaImports: [prepared.report, ...(workspace.figmaImports ?? [])] }
              if (onImport(next, 'Figma library drafts imported', undefined, undefined, { requirePersistence: true })) {
                dialogRef.current?.close()
              } else setError('The library could not be saved. Try again.')
              return
            }
            const next = { ...workspace, project: prepared.project, semanticColourBindings: prepared.semanticColourBindings,
              colourLocks: lockedShadeTokens(workspace.project.foundations.colours, workspace.colourLocks),
              figmaImports: [prepared.report, ...(workspace.figmaImports ?? [])] }
            const draft = rebaseColourDraftAfterImport(workspace, next, readColourDraft(workspace))
            if (onImport(next, prepared.report.tokens || prepared.report.components ? 'Figma drafts imported' : 'Import findings saved', draft)) {
              event.currentTarget.closest('dialog')?.close()
            }
          }}>{hasDrafts ? 'Import drafts' : library ? 'Done' : 'Save import findings'}</button>
          : <button className="onboarding-button" data-primary="true" type="submit" disabled={busy}>Read Figma link</button>}
      </div>
    </form>
  </dialog>
}

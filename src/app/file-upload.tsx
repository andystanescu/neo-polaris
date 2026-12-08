import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import alertTriangle from './assets/icon-alert-triangle.svg'
import './file-upload.css'

export function FileUpload({ accept, helper, onFiles, onReadingChange, multiple = true, title, replacement = false }: {
  accept: string
  helper: string
  multiple?: boolean
  title?: string
  replacement?: boolean
  onFiles: (files: readonly File[], signal: AbortSignal) => Promise<void>
  onReadingChange?: (reading: boolean) => void
}) {
  const id = useId()
  const picker = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController>(null)
  const [dragging, setDragging] = useState(false)
  const [reading, setReading] = useState<string>()
  const [error, setError] = useState<{ title: string; detail: string }>()

  useEffect(() => () => request.current?.abort(), [])

  function cancelRead() {
    request.current?.abort()
    request.current = null
    setReading(undefined)
    onReadingChange?.(false)
  }

  async function choose(files: FileList | null) {
    if (!files?.length || request.current) return
    const selection = Array.from(files)
    const controller = new AbortController()
    request.current = controller
    setReading(selection.length === 1 ? selection[0]!.name : `${selection.length} files`)
    onReadingChange?.(true)
    setError(undefined)
    try {
      await onFiles(selection, controller.signal)
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError({ title: 'Could not read the selected files',
          detail: cause instanceof Error ? cause.message : 'Could not read this file.' })
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setReading(undefined)
        onReadingChange?.(false)
      }
    }
  }

  function trackDrag(event: DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = request.current ? 'none' : 'copy'
    if (!request.current) setDragging(true)
  }

  const inline = replacement && !error && !dragging && !reading
  return <section className={inline ? 'file-upload-inline' : 'file-upload'} aria-labelledby={inline ? undefined : `${id}-title`} data-dragging={dragging}
    data-error={Boolean(error)} onDragOver={trackDrag}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false) }}
    onDrop={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      setDragging(false)
      void choose(event.dataTransfer.files)
    }}>
    {!inline && (error ? <img className="file-upload-icon" src={alertTriangle} alt="" /> :
      <svg className="file-upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="m8 12 4-4 4 4m-4-4v8" />
      </svg>)}
    {!inline && <div aria-live="polite" aria-atomic="true">
      <p id={`${id}-title`} className="file-upload-title">
        {reading ? `Reading ${reading}…` : dragging ? 'Drop to upload' : error?.title ?? title ?? (multiple ? 'Drop files to upload' : 'Drop a file to upload')}
      </p>
      <p id={`${id}-hint`} className="file-upload-hint">{dragging ? helper : error?.detail ?? helper}</p>
    </div>}
    <input ref={picker} type="file" accept={accept} multiple={multiple} hidden onChange={event => {
      void choose(event.currentTarget.files)
      event.currentTarget.value = ''
    }} />
    <button className="onboarding-button file-upload-button" type="button" aria-describedby={inline ? undefined : `${id}-hint`}
      onClick={() => { if (reading) cancelRead(); else picker.current?.click() }}>
      {reading ? 'Cancel reading' : replacement ? 'Replace file' : multiple ? 'Choose files' : 'Choose file'}
    </button>
  </section>
}

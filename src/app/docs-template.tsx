import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { docGroups, docSections, docSectionReview, type DocSectionId, type DocStarter, type Documentation, type WrittenDocBlock } from '../domain/documentation.ts'
import { SelectInput } from './form-fields.tsx'
import { OptionChip } from './option-chip.tsx'
import { ComplianceRow } from './compliance-row.tsx'
import { DocBadge, DocBlock } from './doc-block.tsx'
import { DocSectionRow } from './doc-section-row.tsx'
import check from './assets/icon-check.svg'
import './docs-template.css'

type GeneratedBlock = { id: string; label: string; body: ReactNode; source: string; preview?: ReactNode }
export type DocSectionContent = {
  title?: string; description?: string; generated?: readonly GeneratedBlock[]; generatedAfterIntro?: boolean
  generatedEmpty?: boolean; specimen?: ReactNode; meta?: string; reviewKey?: string; action?: { label: string; href: string }
}
export type DocSectionsContent = Partial<Record<DocSectionId, DocSectionContent>>

const mobileQuery = '(width < 768px)'
function watchMobile(onChange: () => void) {
  const query = window.matchMedia(mobileQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function DocsTemplate({ name, route, section, defaultSection = 'overview', docs, starter, content, libraryHref, historyHref,
  lastChange, onChange }: {
  name: string; route: string; section: string | undefined; defaultSection?: DocSectionId; docs: Documentation
  starter: DocStarter; content: DocSectionsContent; libraryHref?: string; historyHref?: string
  lastChange?: string | undefined; onChange?: (docs: Documentation) => void
}) {
  const mobile = useSyncExternalStore(watchMobile, () => window.matchMedia(mobileQuery).matches)
  const readOnly = !onChange
  const [mode, setMode] = useState<'edit' | 'preview'>(() => readOnly || mobile ? 'preview' : 'edit')
  const [editing, setEditing] = useState<string>()
  const heading = useRef<HTMLHeadingElement>(null)
  const sheet = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const index = docSections.findIndex(item => item.id === section)
  const active = docSections[index] ?? docSections.find(item => item.id === defaultSection) ?? docSections[0]
  const id = active.id
  const current = content[id]
  const readPreview = readOnly || mode === 'preview'
  const cards = docSections.map(item => {
    const details = content[item.id]
    const generated = !details?.generatedEmpty && Boolean(details?.generated?.length || details?.specimen)
    return { ...item, title: details?.title ?? item.title, generated,
      ...docSectionReview(item.id, docs, starter, generated, details?.reviewKey) }
  })
  const item = cards.find(entry => entry.id === id)!
  const blocks = item.blocks
  const filled = item.filled || item.generated
  const sections = cards.filter(entry => !readPreview || entry.required || entry.filled || entry.generated)
  const position = cards.indexOf(item) + 1
  const shownIndex = sections.findIndex(entry => entry.id === id)
  const previous = sections[shownIndex - 1], next = sections[shownIndex + 1]
  const ready = cards.filter(entry => entry.status === 'ready' || entry.status === 'auto').length
  const editIndex = blocks.findIndex(block => block.id === editing)
  const editBlock = blocks[editIndex]
  const previousId = useRef(id)

  useEffect(() => {
    if (previousId.current === id) return
    previousId.current = id
    setEditing(undefined)
    heading.current?.focus()
  }, [id])
  useEffect(() => {
    if (!mobile || readPreview || !editBlock) return
    const dialog = sheet.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [mobile, readPreview, editBlock?.id])

  function changeBlocks(nextBlocks: readonly WrittenDocBlock[]) {
    onChange?.({ ...docs, written: { ...docs.written, [id]: nextBlocks } })
  }

  function addBlock() {
    const block = { id: crypto.randomUUID(), label: 'New block', body: '' }
    changeBlocks([...blocks, block])
    setEditing(block.id)
  }

  function updateBlock(block: WrittenDocBlock) {
    changeBlocks(blocks.map(entry => entry.id === block.id ? block : entry))
  }

  function moveBlock(direction: number) {
    if (!editBlock || !blocks[editIndex + direction]) return
    const nextBlocks = [...blocks]
    nextBlocks.splice(editIndex, 1)
    nextBlocks.splice(editIndex + direction, 0, editBlock)
    changeBlocks(nextBlocks)
  }

  function finishEditing() {
    sheet.current?.close()
    setEditing(undefined)
    heading.current?.focus()
  }

  function changeMode(nextMode: 'edit' | 'preview') {
    setEditing(undefined)
    setMode(nextMode)
    if (nextMode === 'preview' && !active.required && !filled) window.location.hash = `${route}/overview`
  }

  const sectionName = (key: DocSectionId) => `${route}/${key}`
  const meta = (entry: typeof item) => entry.status === 'missing' ? (entry.required ? 'required' : 'optional')
    : entry.status === 'review' ? content[entry.id]?.meta ?? 'to review' : content[entry.id]?.meta ?? (entry.status === 'auto' ? 'generated' : 'written')
  const writtenEditor = editBlock && <div className="doc-block-fields" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); finishEditing() }
  }}>
    <label>Block title<input value={editBlock.label} onChange={event => updateBlock({ ...editBlock, label: event.currentTarget.value })} /></label>
    <label>Block text<textarea autoFocus rows={5} value={editBlock.body}
      onChange={event => updateBlock({ ...editBlock, body: event.currentTarget.value })} /></label>
    <div className="doc-block-actions">
      <button className="onboarding-button" type="button" disabled={editIndex < 1} onClick={() => moveBlock(-1)}>Move up</button>
      <button className="onboarding-button" type="button" disabled={editIndex >= blocks.length - 1} onClick={() => moveBlock(1)}>Move down</button>
      <button className="onboarding-button doc-remove-block" type="button" onClick={() => {
        changeBlocks(blocks.filter(block => block.id !== editBlock.id))
        finishEditing()
      }}>Remove</button>
      <button className="onboarding-button" type="button" onClick={finishEditing}>Done</button>
    </div>
  </div>

  const renderWritten = (block: WrittenDocBlock) => readPreview ? (
    block.body.trim() && <section key={block.id} className="doc-preview-block">
      <h3>{block.label.trim() || 'Untitled block'}</h3><p>{block.body}</p>
    </section>
  ) : <DocBlock key={block.id} label={block.label.trim() || 'Untitled block'} editing={editing === block.id}
    onEdit={editing === block.id && !mobile ? undefined : () => setEditing(block.id)}>
    {editing === block.id && !mobile ? writtenEditor : <span className="doc-written-text">{block.body || 'Add text to this block.'}</span>}
  </DocBlock>

  const generated = current?.generated?.map(block => readPreview ? (
    <section key={block.id} className="doc-preview-block"><h3>{block.label}</h3>{block.preview ?? block.body}<p className="doc-source">{block.source}</p></section>
  ) : <DocBlock key={block.id} label={block.label} source={block.source}>{block.body}</DocBlock>)
  const introCount = current?.generatedAfterIntro || current?.specimen ? 1 : 0
  const sectionType = item.generated ? (item.filled ? 'Mixed' : 'Auto') : 'Written'

  return <div className="docs-layout" data-reader={readOnly}>
    <div className="docs-outline">
      <nav className="onboarding-panel doc-outline-panel" aria-label="Documentation sections">
        <header><h2>Sections</h2>{!readOnly && <DocBadge>{ready} of {cards.length} ready</DocBadge>}</header>
        {docGroups.map(group => {
          const entries = sections.filter(entry => entry.group === group)
          return entries.length > 0 && <div key={group} className="doc-outline-group">
            <p>{group}</p>
            <ul>{entries.map(entry => <DocSectionRow key={entry.id} href={sectionName(entry.id)}
              title={entry.title} selected={entry.id === id} status={entry.status} meta={readOnly ? '' : meta(entry)} />)}</ul>
          </div>
        })}
        {!readOnly && <p className="doc-muted doc-outline-note">Every Polaris doc uses these 12 sections in four groups. Foundations use Scale and Tokens &amp; modes for sections 2 and 3.</p>}
      </nav>
      {libraryHref && <aside className="onboarding-panel doc-library-card"><h2>Doc page</h2>
        <p className="doc-muted">Read the saved documentation in the Library. Draft edits stay in the workspace until you save a version.</p>
        <a href={libraryHref}>Open the {name} doc page</a>
      </aside>}
    </div>
    <div className="doc-section-select">
      <SelectInput label="Documentation section" value={id} onChange={event => { window.location.hash = sectionName(event.currentTarget.value as DocSectionId) }}>
        {sections.map(entry => <option key={entry.id} value={entry.id}>Section {cards.indexOf(entry) + 1} of {cards.length} · {entry.title}</option>)}
      </SelectInput>
    </div>
    <article className="onboarding-panel doc-canvas" data-preview={readPreview} aria-labelledby={headingId}>
      <div className="doc-toolbar">
        {!readOnly && <div role="radiogroup" aria-label="Documentation view" onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault()
          const nextMode = mode === 'edit' ? 'preview' : 'edit'
          changeMode(nextMode)
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[nextMode === 'edit' ? 0 : 1]?.focus()
        }}>
          <OptionChip radio label="Edit" selected={mode === 'edit'} onSelect={() => changeMode('edit')} />
          <OptionChip radio label="Preview" selected={mode === 'preview'} onSelect={() => changeMode('preview')} />
        </div>}
        <p className="doc-muted">Section {position} of {cards.length}</p>
      </div>
      <h2 id={headingId} ref={heading} tabIndex={-1}>{item.title}</h2>
      {!filled && (readPreview || !blocks.length) && <div className="doc-empty">
        <strong>{readPreview ? 'Not written yet' : `Start writing ${item.title.toLowerCase()}`}</strong>
        {!readPreview && <p>{current?.description ?? 'Add a written block to this section.'}</p>}
      </div>}
      {blocks.slice(0, introCount).map(renderWritten)}
      {current?.specimen}
      {generated}
      {blocks.slice(introCount).map(renderWritten)}
      {!readPreview && (item.filled || !item.generated) && <button className="doc-add" type="button" onClick={addBlock}>
        <span className="doc-add-icon" aria-hidden="true" /> Add block
      </button>}
      {readPreview && <nav className="doc-pager" aria-label="Previous and next sections">
        {previous && <a href={sectionName(previous.id)}>‹ {previous.title}</a>}
        {next && <a href={sectionName(next.id)}>{next.title} ›</a>}
      </nav>}
    </article>
    {!readOnly && <details className="onboarding-panel doc-inspector" open key={id}>
      <summary>Section inspector</summary>
      <div className="doc-inspector-body">
        <header><h2>{item.title}</h2><DocBadge auto={sectionType === 'Auto'}>{sectionType}</DocBadge></header>
        {current?.description && <p className="doc-muted">{current.description}</p>}
        {!readPreview ? <>
          <h3>Checks</h3>
          <ul className="doc-checks">
            {item.generated && <ComplianceRow check="Generated figures current" result="pass" value="Live" />}
            {item.required && <ComplianceRow check="Required section filled" result={filled ? 'pass' : 'fail'} value={filled ? 'yes' : 'no'} />}
            {item.filled && <ComplianceRow check="Reviewed since last change" result={item.status === 'ready' ? 'pass' : 'pending'}
              value={item.status === 'ready' ? 'yes' : 'no'} />}
          </ul>
          {item.generated && <p className="doc-muted">Generated blocks refresh when their source changes. Written guidance can be reviewed separately.</p>}
          {item.filled && <button className="onboarding-button" data-primary="true" type="button" disabled={item.status === 'ready'}
            onClick={() => onChange?.({ ...docs, reviewed: { ...docs.reviewed, [id]: item.signature } })}>
            <img src={check} width="16" height="16" alt="" /> Mark reviewed
          </button>}
        </> : <p className="doc-muted">This preview shows the section as readers see it.</p>}
        {current?.action && <a className="onboarding-button doc-inspector-action" href={current.action.href}>
          <span className="doc-external-icon" aria-hidden="true" /> {current.action.label}
        </a>}
        {historyHref && <>
          <div className="doc-inspector-note"><h3>Saving versions</h3>
            <p className="doc-muted">Save adds the documentation and its {name.toLowerCase()} data to the same version.</p>
          </div>
          <div className="doc-inspector-note"><h3>Last change</h3>
            <p className="doc-muted">{lastChange ? `Last saved on ${lastChange}.` : 'There are no saved changes for this section yet.'}</p>
            <a href={historyHref}>See doc changes in History</a>
          </div>
        </>}
      </div>
    </details>}
    {mobile && !readPreview && <dialog className="doc-edit-sheet" ref={sheet} aria-label="Edit documentation block"
      onClose={() => setEditing(undefined)}>{writtenEditor}</dialog>}
  </div>
}

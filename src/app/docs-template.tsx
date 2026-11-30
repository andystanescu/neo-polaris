import { useEffect, useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { docGroups, docRequirements, docSections, docSectionReview, type DocRequirement, type DocSectionId, type DocStarter, type Documentation, type WrittenDocBlock } from '../domain/documentation.ts'
import { documentationMarkdown } from '../domain/doc-markdown.ts'
import { SelectInput } from './form-fields.tsx'
import { ComplianceRow } from './compliance-row.tsx'
import { DocBadge, DocBlock } from './doc-block.tsx'
import { DocSectionRow } from './doc-section-row.tsx'
import { downloadFile } from './download-file.ts'
import check from './assets/icon-check.svg'
import './docs-template.css'

type GeneratedBlock = { id: string; label: string; body: ReactNode; source: string; markdown: string }
export type DocSectionContent = {
  title?: string; description?: string; generated?: readonly GeneratedBlock[]; generatedAfterIntro?: boolean
  generatedEmpty?: boolean; specimen?: ReactNode; meta?: string; reviewKey?: string; action?: { label: string; href: string }
}
export type DocSectionsContent = Partial<Record<DocSectionId, DocSectionContent>>
export type DocsDownload = { download: () => void }

const introBlocks = (section: DocSectionContent | undefined) => section?.generatedAfterIntro || section?.specimen ? 1 : 0

export function DocsTemplate({ name, route, section, defaultSection = 'overview', docs, starter, content, libraryHref, historyHref,
  lastChange, onChange, downloadRef }: {
  name: string; route: string; section: string | undefined; defaultSection?: DocSectionId; docs: Documentation
  starter: DocStarter; content: DocSectionsContent; libraryHref?: string; historyHref?: string
  lastChange?: string | undefined; onChange?: (docs: Documentation) => void
  downloadRef?: Ref<DocsDownload> | undefined
}) {
  const readOnly = !onChange
  const [editing, setEditing] = useState<{ section: DocSectionId; block: string }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const cards = docSections.map(item => {
    const details = content[item.id]
    const generated = !details?.generatedEmpty && Boolean(details?.generated?.length || details?.specimen)
    return { ...item, title: details?.title ?? item.title, generated,
      ...docSectionReview(item.id, docs, starter, generated, details?.reviewKey) }
  })
  const readerSections = cards.filter(entry => entry.requirement !== 'not-applicable' &&
    (entry.requirement === 'required' || entry.filled || entry.generated))
  const sections = readOnly ? readerSections : cards
  const item = sections.find(entry => entry.id === section) ?? sections.find(entry => entry.id === defaultSection) ?? sections[0] ?? cards[0]!
  const id = item.id
  const current = content[id]
  const blocks = item.blocks
  const filled = item.filled || item.generated
  const shownIndex = sections.indexOf(item)
  const position = shownIndex + 1
  const previous = sections[shownIndex - 1], next = sections[shownIndex + 1]
  const required = cards.filter(entry => entry.requirement === 'required')
  const ready = required.filter(entry => entry.status === 'ready' || entry.status === 'auto').length
  const editingBlock = !readOnly && editing?.section === id ? editing.block : undefined
  const editIndex = blocks.findIndex(block => block.id === editingBlock)
  const editBlock = blocks[editIndex]
  const previousId = useRef(id)

  useEffect(() => {
    if (previousId.current === id) return
    previousId.current = id
    setEditing(undefined)
    heading.current?.focus()
  }, [id])
  function changeBlocks(nextBlocks: readonly WrittenDocBlock[]) {
    onChange?.({ ...docs, written: { ...docs.written, [id]: nextBlocks } })
  }

  function addBlock() {
    const block = { id: crypto.randomUUID(), label: 'New block', body: '' }
    changeBlocks([...blocks, block])
    setEditing({ section: id, block: block.id })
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
    setEditing(undefined)
    heading.current?.focus()
  }

  function downloadMarkdown() {
    const markdown = documentationMarkdown(name, readerSections.map(entry => {
      const section = content[entry.id]
      const intro = introBlocks(section)
      const written = entry.blocks.map(block => ({ label: block.label.trim() || 'Untitled block', markdown: block.body }))
      return { title: entry.title, blocks: [...written.slice(0, intro), ...(section?.generated ?? []), ...written.slice(intro)] }
    }))
    downloadFile(`polaris-${name.toLowerCase()}.md`, markdown, 'text/markdown')
  }
  useImperativeHandle(downloadRef, () => ({ download: downloadMarkdown }))

  const sectionName = (key: DocSectionId) => `${route}/${key}`
  const meta = (entry: typeof item) => entry.requirement !== 'required' ? docRequirements[entry.requirement]
    : entry.status === 'missing' ? 'required'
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

  const renderWritten = (block: WrittenDocBlock) => readOnly ? (
    block.body.trim() && <section key={block.id} className="doc-preview-block">
      <h3>{block.label.trim() || 'Untitled block'}</h3><p>{block.body}</p>
    </section>
  ) : <DocBlock key={block.id} label={block.label.trim() || 'Untitled block'} editing={editingBlock === block.id}
    onEdit={editingBlock === block.id ? undefined : () => setEditing({ section: id, block: block.id })}>
    {editingBlock === block.id ? writtenEditor : <span className="doc-written-text">{block.body || 'Add text to this block.'}</span>}
  </DocBlock>

  const generated = current?.generated?.map(block => readOnly ? (
    <section key={block.id} className="doc-preview-block"><h3>{block.label}</h3>{block.body}<p className="doc-source">{block.source}</p></section>
  ) : <DocBlock key={block.id} label={block.label} source={block.source}>{block.body}</DocBlock>)
  const introCount = introBlocks(current)
  const sectionType = item.generated ? (item.filled ? 'Mixed' : 'Auto') : 'Written'

  return <div className="docs-layout" data-reader={readOnly}>
    <div className="docs-outline">
      <nav className="onboarding-panel doc-outline-panel" aria-label="Documentation sections">
        <header><h2>Sections</h2>{!readOnly && <DocBadge>{required.length ? `${ready}/${required.length} required ready` : 'None required'}</DocBadge>}</header>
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
    {sections.length > 0 && <div className="doc-section-select">
      <SelectInput label="Documentation section" value={id} onChange={event => { window.location.hash = sectionName(event.currentTarget.value as DocSectionId) }}>
        {sections.map((entry, index) => <option key={entry.id} value={entry.id}>Section {index + 1} of {sections.length} · {entry.title}</option>)}
      </SelectInput>
    </div>}
    <article className="onboarding-panel doc-canvas" aria-labelledby={headingId}>
      <div className="doc-toolbar">
        {position > 0 && <p className="doc-muted">Section {position} of {sections.length}</p>}
        {!downloadRef && <button className="onboarding-button" type="button" onClick={downloadMarkdown} disabled={!readerSections.length}>Download Markdown</button>}
      </div>
      {sections.length === 0 ? <h2 id={headingId}>No sections to show</h2> : <>
        <h2 id={headingId} ref={heading} tabIndex={-1}>{item.title}</h2>
        {!filled && (readOnly || !blocks.length) && <div className="doc-empty">
          <strong>{readOnly ? 'Not written yet' : `Start writing ${item.title.toLowerCase()}`}</strong>
          {!readOnly && <p>{current?.description ?? 'Add a written block to this section.'}</p>}
        </div>}
        {blocks.slice(0, introCount).map(renderWritten)}
        {current?.specimen}
        {generated}
        {blocks.slice(introCount).map(renderWritten)}
        {!readOnly && (item.filled || !item.generated) && <button className="doc-add" type="button" onClick={addBlock}>
          <span className="doc-add-icon" aria-hidden="true" /> Add block
        </button>}
        {readOnly && <nav className="doc-pager" aria-label="Previous and next sections">
          {previous && <a href={sectionName(previous.id)}>‹ {previous.title}</a>}
          {next && <a href={sectionName(next.id)}>{next.title} ›</a>}
        </nav>}
      </>}
    </article>
    {!readOnly && sections.length > 0 && <details className="onboarding-panel doc-inspector" open key={id}>
      <summary>Section inspector</summary>
      <div className="doc-inspector-body">
        <header><h2>{item.title}</h2><DocBadge auto={sectionType === 'Auto'}>{sectionType}</DocBadge></header>
        {current?.description && <p className="doc-muted">{current.description}</p>}
        <SelectInput label="Section requirement" value={item.requirement} onChange={event => {
          onChange?.({ ...docs, requirements: { ...docs.requirements, [id]: event.currentTarget.value as DocRequirement } })
        }}>
          {Object.entries(docRequirements).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectInput>
        {item.requirement === 'required' ? <>
          <h3>Checks</h3>
          <ul className="doc-checks">
            {item.generated && <ComplianceRow check="Generated figures current" result="pass" value="Live" />}
            <ComplianceRow check="Required section filled" result={filled ? 'pass' : 'fail'} value={filled ? 'yes' : 'no'} />
            {item.filled && <ComplianceRow check="Reviewed since last change" result={item.status === 'ready' ? 'pass' : 'pending'}
              value={item.status === 'ready' ? 'yes' : 'no'} />}
          </ul>
          {item.generated && <p className="doc-muted">Generated blocks refresh when their source changes. Written guidance can be reviewed separately.</p>}
        </> : <p className="doc-muted">{item.requirement === 'optional'
          ? 'Optional sections do not affect documentation checks.'
          : 'This section is omitted from published documentation and Markdown downloads.'}</p>}
        {item.requirement !== 'not-applicable' && item.filled && <button className="onboarding-button" data-primary="true" type="button" disabled={item.current}
          onClick={() => onChange?.({ ...docs, reviewed: { ...docs.reviewed, [id]: item.signature } })}>
          <img src={check} width="16" height="16" alt="" /> Mark reviewed
        </button>}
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
  </div>
}

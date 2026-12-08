import { lazy, Suspense, useEffect, useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { docGroups, docRequirements, docSections, docSectionReview, type DocRequirement, type DocSectionId, type DocStarter, type Documentation, type WrittenDocBlock } from '../domain/documentation.ts'
import { documentationMarkdown } from '../domain/doc-markdown.ts'
import { foundationDocStarter, type FoundationDocName } from '../domain/foundation-docs.ts'
import { SelectInput } from './form-fields.tsx'
import { ComplianceRow } from './compliance-row.tsx'
import { DocBadge, DocBlock } from './doc-block.tsx'
import { DocSectionRow } from './doc-section-row.tsx'
import { downloadFile } from './download-file.ts'
import check from './assets/icon-check.svg'
import './docs-template.css'

const DocMarkdownPreview = lazy(() => import('./doc-markdown-preview.tsx'))

type GeneratedBlock = { id: string; label: string; body: ReactNode; source: string; markdown: string; reference?: boolean }
export type DocSectionContent = {
  title?: string; description?: string; generated?: readonly GeneratedBlock[]; generatedAfterIntro?: boolean
  generatedEmpty?: boolean; specimen?: ReactNode; meta?: string; reviewKey?: string; action?: { label: string; href: string }
}
export type DocSectionsContent = Partial<Record<DocSectionId, DocSectionContent>>
export type DocsDownload = { download: () => void }

const introBlocks = (section: DocSectionContent | undefined) => section?.generatedAfterIntro || section?.specimen ? 1 : 0
function markdownPreview(text: string, readOnly = false) {
  return text.trim()
    ? <Suspense fallback={null}><DocMarkdownPreview text={text} /></Suspense>
    : readOnly ? null : <p className="doc-muted">Add text to this block.</p>
}
const generatedBlocks = (section: DocSectionContent | undefined, edits: readonly WrittenDocBlock[]) => {
  const blocks = section?.generated ?? []
  return [...blocks.map(original => ({ original, edit: edits.find(entry => entry.id === original.id) })),
    ...edits.filter(edit => !blocks.some(original => original.id === edit.id)).map(edit => ({ original: undefined, edit }))]
}

export function docSectionCards(name: string, docs: Documentation, starter: DocStarter, content: DocSectionsContent, component = false) {
  const defaults = component ? starter : foundationDocStarter(name as FoundationDocName, starter, id => {
    const details = content[id]
    return !details?.generatedEmpty && Boolean(details?.generated?.length || details?.specimen)
  })
  return docSections.filter(item => !component || !['building', 'applying', 'using', 'decisions'].includes(item.id)).map(item => {
    const details = content[item.id]
    const live = details?.generated?.filter(block => !docs.generatedEdits?.[item.id]?.some(edit => edit.id === block.id)) ?? []
    const hasReference = !details?.generatedEmpty && live.some(block => block.reference)
    const generated = !details?.generatedEmpty && Boolean(live.length || details?.specimen)
    const review = docSectionReview(item.id, docs, defaults, generated, details?.reviewKey)
    return { ...item, title: details?.title ?? item.title, generated, hasReference, hasGuidance: live.some(block => !block.reference),
      hasEdits: Boolean(docs.generatedEdits?.[item.id]?.length), ...review,
      status: review.status === 'auto' && !hasReference ? 'ready' as const : review.status }
  })
}

export function DocsTemplate({ name, route, section, defaultSection = 'overview', docs, starter, content, libraryHref, historyHref,
  lastChange, onChange, downloadRef, component = false, showReviewStatus = false }: {
  name: string; route: string; section: string | undefined; defaultSection?: DocSectionId; docs: Documentation; component?: boolean
  starter: DocStarter; content: DocSectionsContent; libraryHref?: string; historyHref?: string
  lastChange?: string | undefined; onChange?: (docs: Documentation) => void
  downloadRef?: Ref<DocsDownload> | undefined
  showReviewStatus?: boolean
}) {
  const readOnly = !onChange
  const [editing, setEditing] = useState<{ section: DocSectionId; block: string; generated?: boolean }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const cards = docSectionCards(name, docs, starter, content, component)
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
  const editingBlock = !readOnly && editing?.section === id && !editing.generated ? editing.block : undefined
  const editingGenerated = !readOnly && editing?.section === id && editing.generated ? editing.block : undefined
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

  function changeGenerated(blockId: string, value?: WrittenDocBlock) {
    const edits = docs.generatedEdits?.[id] ?? []
    const index = edits.findIndex(block => block.id === blockId)
    const next = [...edits]
    if (index < 0 && value) next.push(value)
    else if (index >= 0) next.splice(index, 1, ...(value ? [value] : []))
    const sections = { ...docs.generatedEdits }
    if (next.length) sections[id] = next
    else delete sections[id]
    const { generatedEdits: _generatedEdits, ...rest } = docs
    onChange?.(Object.keys(sections).length ? { ...rest, generatedEdits: sections } : rest)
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
      const generated = generatedBlocks(section, docs.generatedEdits?.[entry.id] ?? []).flatMap(({ original, edit }) =>
        edit ? [{ label: edit.label.trim() || 'Untitled block', markdown: edit.body }] : original ? [original] : [])
      return { title: entry.title, blocks: [...written.slice(0, intro), ...generated, ...written.slice(intro)] }
    }))
    downloadFile(`polaris-${name.toLowerCase()}.md`, markdown, 'text/markdown')
  }
  useImperativeHandle(downloadRef, () => ({ download: downloadMarkdown }))

  const sectionName = (key: DocSectionId) => `${route}/${key}`
  const meta = (entry: typeof item) => entry.requirement !== 'required' ? docRequirements[entry.requirement]
    : entry.status === 'missing' ? 'required'
    : entry.status === 'review' ? content[entry.id]?.meta ?? 'to review' : content[entry.id]?.meta ?? (entry.status === 'auto' ? 'generated' : 'written')
  function blockEditor(block: WrittenDocBlock, onUpdate: (block: WrittenDocBlock) => void, actions: ReactNode) {
    return <div className="doc-block-fields" onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); finishEditing() }
    }}>
      <label>Block title<input value={block.label} onChange={event => onUpdate({ ...block, label: event.currentTarget.value })} /></label>
      <label>Block text<textarea autoFocus rows={5} value={block.body} onChange={event => onUpdate({ ...block, body: event.currentTarget.value })} /></label>
      <div className="doc-block-actions">
        {actions}
        <button className="onboarding-button" type="button" onClick={finishEditing}>Done</button>
      </div>
    </div>
  }
  const writtenEditor = editBlock && blockEditor(editBlock, updateBlock, <>
      <button className="onboarding-button" type="button" disabled={editIndex < 1} onClick={() => moveBlock(-1)}>Move up</button>
      <button className="onboarding-button" type="button" disabled={editIndex >= blocks.length - 1} onClick={() => moveBlock(1)}>Move down</button>
      <button className="onboarding-button doc-remove-block" type="button" onClick={() => {
        changeBlocks(blocks.filter(block => block.id !== editBlock.id))
        finishEditing()
      }}>Remove</button>
  </>)

  const renderWritten = (block: WrittenDocBlock) => readOnly ? (
    block.body.trim() && <section key={block.id} className="doc-block doc-preview-block">
      <h3>{block.label.trim() || 'Untitled block'}</h3>{markdownPreview(block.body, true)}
    </section>
  ) : <DocBlock key={block.id} label={block.label.trim() || 'Untitled block'} editing={editingBlock === block.id}
    onEdit={editingBlock === block.id ? undefined : () => setEditing({ section: id, block: block.id })}>
    {editingBlock === block.id ? writtenEditor : markdownPreview(block.body)}
  </DocBlock>

  const generated = generatedBlocks(current, docs.generatedEdits?.[id] ?? []).map(({ original, edit }) => {
    const block = edit ?? { id: original!.id, label: original!.label, body: original!.markdown }
    const label = block.label.trim() || 'Untitled block'
    const preview = !edit ? original?.body : markdownPreview(edit.body, readOnly)
    if (readOnly) return (!edit || Boolean(edit.body.trim())) && <section key={block.id} className="doc-block doc-preview-block">
      <h3>{label}</h3>{preview}{original && !edit && <p className="doc-source">{original.source}</p>}
    </section>
    const active = editingGenerated === block.id
    function updateGenerated(next: WrittenDocBlock) {
      changeGenerated(block.id, original && next.label === original.label && next.body === original.markdown ? undefined : next)
    }
    return <DocBlock key={block.id} label={label} source={edit ? undefined : original?.source}
      auto={Boolean(!edit && original?.reference && !current?.generatedEmpty)} customized={Boolean(edit)} editing={active}
      onEdit={active ? undefined : () => setEditing({ section: id, block: block.id, generated: true })}>
      {active ? blockEditor(block, updateGenerated, edit && <button className="onboarding-button" type="button"
        onClick={() => { changeGenerated(block.id); finishEditing() }}>{original ? 'Reset to generated' : 'Remove'}</button>) : preview}
    </DocBlock>
  })
  const introCount = introBlocks(current)
  const sectionType = item.hasReference ? (item.hasGuidance || item.filled ? 'Mixed' : 'Auto') : 'Written'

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
        {!readOnly && !component && <p className="doc-muted doc-outline-note">Every Polaris doc uses these 12 sections in four groups. Sections 2 and 3 are {content.anatomy?.title ?? 'Scale'} and {content.variants?.title ?? 'Tokens & modes'}.</p>}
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
        {readOnly && showReviewStatus && (item.status === 'missing' || item.status === 'review') && <p className="doc-muted">
          {item.status === 'missing' ? 'This required section is missing from the published version.'
            : 'This section still needs review in the published version.'}
        </p>}
        {!filled && (readOnly || !blocks.length) && <div className="doc-empty">
          <strong>{readOnly ? 'Not written yet' : `Start writing ${item.title.toLowerCase()}`}</strong>
          {!readOnly && <p>{current?.description ?? 'Add a written block to this section.'}</p>}
        </div>}
        {blocks.slice(0, introCount).map(renderWritten)}
        {current?.specimen}
        {generated}
        {blocks.slice(introCount).map(renderWritten)}
        {!readOnly && <button className="doc-add" type="button" onClick={addBlock}>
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
            {item.hasReference && item.generated && <ComplianceRow check="Generated figures current" result="pass" value="Live" />}
            <ComplianceRow check="Required section filled" result={filled ? 'pass' : 'fail'} value={filled ? 'yes' : 'no'} />
            {item.filled && <ComplianceRow check="Reviewed since last change" result={item.status === 'ready' ? 'pass' : 'pending'}
              value={item.status === 'ready' ? 'yes' : 'no'} />}
          </ul>
          {(item.generated || item.hasEdits) && <p className="doc-muted">Generated blocks refresh with their source. Custom blocks keep your edits until you reset them.</p>}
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

import { useId, type ReactNode } from 'react'

export function DocBadge({ children, auto }: { children: ReactNode; auto?: boolean }) {
  return <span className="doc-badge" data-auto={auto}>{children}</span>
}

export function DocBlock({ label, children, source, editing, onEdit, auto, customized }: {
  label: string; children: ReactNode; source?: string | undefined; editing?: boolean
  auto?: boolean; customized?: boolean
  onEdit?: (() => void) | undefined
}) {
  const id = useId()
  return <section className="doc-block" data-editing={editing} aria-labelledby={id}>
    <header>
      <h3 id={id}>{editing && <span className="doc-block-grip" aria-hidden="true" />}{label}</h3>
      <div className="doc-block-header-actions">
        {onEdit && <button type="button" className={auto ? 'doc-edit-generated' : 'doc-edit-inline'}
          aria-label={`Edit ${label}`} onClick={onEdit}>Edit</button>}
        <DocBadge auto={Boolean(auto)}>{auto ? 'Auto' : customized ? 'Custom' : 'Written'}</DocBadge>
      </div>
    </header>
    {onEdit && !auto ? <div className="doc-inline-preview" onClick={event => {
      if (event.target instanceof Element && event.target.closest('a, button, input, summary')) return
      if (event.currentTarget.ownerDocument.getSelection()?.type === 'Range') return
      onEdit()
    }}>{children}</div> : children}
    {source && <p className="doc-source">{source}</p>}
  </section>
}

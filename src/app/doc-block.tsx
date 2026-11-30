import { useId, type ReactNode } from 'react'

export function DocBadge({ children, auto }: { children: ReactNode; auto?: boolean }) {
  return <span className="doc-badge" data-auto={auto}>{children}</span>
}

export function DocBlock({ label, children, source, editing, onEdit }: {
  label: string; children: ReactNode; source?: string | undefined; editing?: boolean
  onEdit?: (() => void) | undefined
}) {
  const id = useId()
  return <section className="doc-block" data-editing={editing} aria-labelledby={id}>
    <header>
      <h3 id={id}>{editing && <span className="doc-block-grip" aria-hidden="true" />}{label}</h3>
      <DocBadge auto={Boolean(source)}>{source ? 'Auto' : 'Written'}</DocBadge>
    </header>
    {onEdit ? <button type="button" className="doc-edit-block" aria-label={`Edit ${label}`} onClick={onEdit}>{children}</button> : children}
    {source && <p className="doc-source">{source}</p>}
  </section>
}

import type { ReactNode } from 'react'
import './component-card.css'

export function ComponentCard({ title, version, status, meta, preview, href }: {
  title: string; version?: string | undefined; status: 'Draft' | 'Empty' | 'Issues'; meta: string; preview: ReactNode; href: string
}) {
  return <li><a className="component-card" href={href}
    aria-label={[title, version && 'version ' + version, status].filter(Boolean).join(', ')}>
    <div className="component-card-preview" aria-hidden="true" inert>{preview}</div>
    <div className="component-card-body">
      <div className="component-card-heading"><strong title={title}>{title}</strong>{version && <code>v{version}</code>}</div>
      <small title={meta}>{meta}</small>
      <span className="component-card-status" data-status={status}>{status}</span>
    </div>
  </a></li>
}

import { useId, type ReactNode } from 'react'
import './component-card.css'

function CardLink({ href, label, description, action, children }: {
  href: string; label: string; description?: string; action?: boolean; children: ReactNode
}) {
  return <li><a className={action ? 'component-card action-card' : 'component-card'} href={href}
    aria-label={label} aria-describedby={description}>{children}</a></li>
}

export function ComponentCard({ title, version, status, meta, preview, href }: {
  title: string; version?: string | undefined; status: 'Draft' | 'Empty' | 'Issues' | 'Published'; meta: string; preview: ReactNode; href: string
}) {
  return <CardLink href={href} label={[title, version && 'version ' + version, status].filter(Boolean).join(', ')}>
    <div className="component-card-preview" aria-hidden="true" inert>{preview}</div>
    <div className="component-card-body">
      <div className="component-card-heading"><strong title={title}>{title}</strong>{version && <code>v{version}</code>}</div>
      <small title={meta}>{meta}</small>
      <span className="component-card-status" data-status={status}>{status}</span>
    </div>
  </CardLink>
}

export function ActionCard({ title, description, icon, href, accent }: {
  title: string; description: string; icon: string; href: string; accent?: boolean
}) {
  const id = useId()
  return <CardLink action href={href} label={title} description={id}>
    <span className="action-card-tile" data-accent={accent} aria-hidden="true">
      <img src={icon} width={22} height={22} alt="" />
      <span style={{ maskImage: `url("${icon}")` }} />
    </span>
    <strong>{title}</strong>
    <span className="action-card-description" id={id}>{description}</span>
  </CardLink>
}

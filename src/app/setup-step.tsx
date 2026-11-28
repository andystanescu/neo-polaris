import './setup-step.css'

export type SetupStatus = 'Done' | 'Current' | 'In progress' | 'To do' | 'Blocked' | 'Skipped'

export function SetupStep({ number, title, detail, status, meta, href, action = 'Start', compact = false }: {
  number: number; title: string; detail?: string; status: SetupStatus; meta?: string
  href: string; action?: string; compact?: boolean
}) {
  return <a className="setup-step" href={href} data-status={status} data-compact={compact}
    aria-current={status === 'Current' ? 'step' : undefined}>
    <span className="setup-marker" aria-hidden="true">{status === 'Done' || status === 'Blocked'
      ? <span className="setup-icon" /> : status === 'Skipped' ? '–' : number}</span>
    <span className="setup-copy"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    {meta && <small className="setup-meta">{meta}</small>}
    {status === 'Current' ? <span className="setup-start">{action}</span>
      : status === 'To do' ? <><span className="sr-only">To do</span><span className="setup-chevron" aria-hidden="true" /></>
      : <span className="setup-badge">{status}</span>}
  </a>
}

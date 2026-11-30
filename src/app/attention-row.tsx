import { useId } from 'react'
import type { HealthCounts } from '../domain/health.ts'

const severityNames: Record<keyof HealthCounts, string> = { fails: 'Fails a check', warnings: 'Warning', decisions: 'Needs a decision' }

export function AttentionRow({ severity, title, detail, location, href }: {
  severity: keyof HealthCounts; title: string; detail: string; location: string; href: string
}) {
  const id = useId()
  return <li className="attention-row" data-severity={severity}>
    <a href={href} aria-labelledby={`${id}-title ${id}-severity ${id}-location`} aria-describedby={`${id}-detail`}>
      <span className="attention-row-icon" aria-hidden="true" />
      <span className="attention-row-text">
        <strong id={`${id}-title`}>{title}</strong>
        <span id={`${id}-detail`}>{detail}</span>
      </span>
      <span className="attention-row-location" id={`${id}-location`}>{location}</span>
      <span className="attention-row-severity" id={`${id}-severity`}>{severityNames[severity]}</span>
      <span className="attention-row-chevron" aria-hidden="true" />
    </a>
  </li>
}

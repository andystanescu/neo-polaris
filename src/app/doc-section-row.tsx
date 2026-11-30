import type { DocSectionStatus } from '../domain/documentation.ts'

const statusLabels = { ready: 'Ready', auto: 'Generated', review: 'Needs review', missing: 'Missing',
  optional: 'Optional', 'not-applicable': 'Not applicable' }

export function DocSectionRow({ href, title, selected, status, meta }: {
  href: string; title: string; selected: boolean; status: DocSectionStatus; meta: string
}) {
  return <li><a className="doc-section-row" href={href} aria-current={selected ? 'page' : undefined} data-status={status}>
    <span className="doc-section-icon" aria-hidden="true" />
    <span className="sr-only">{statusLabels[status]}: </span><strong>{title}</strong>
    <code>{meta}</code>
  </a></li>
}

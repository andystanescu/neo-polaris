import type { ReactNode } from 'react'
import './compliance-row.css'

export type ComplianceResult = 'pass' | 'pending' | 'fail' | 'warning' | 'info'

const resultLabel: Record<ComplianceResult, string> = { pass: 'Pass', pending: 'Pending', fail: 'Fail', warning: 'Warning', info: 'Information' }

export function ComplianceRow({ check, result, value, criterion, href, action, size = 'default' }: {
  check: string; result: ComplianceResult; value?: string; criterion?: string; href?: string
  action?: ReactNode
  size?: 'default' | 'compact' | 'detail'
}) {
  const content = <>
    <span className="compliance-row-icon" aria-hidden="true" />
    <span className="compliance-row-label">{check}{criterion && <> · <code>{criterion}</code></>}
      <span className="sr-only">, {resultLabel[result]}</span>
    </span>
    {value && <span className="compliance-row-value">{value}</span>}
  </>
  return <li className="compliance-row" data-result={result} data-size={size}>
    {href ? <a className="compliance-row-body" href={href}>{content}</a> : <div className="compliance-row-body">{content}{action}</div>}
  </li>
}

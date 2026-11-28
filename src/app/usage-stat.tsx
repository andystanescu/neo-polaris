import type { CSSProperties } from 'react'
import alert from './assets/icon-alert-triangle.svg'
import up from './assets/stat-trend-up.svg'
import down from './assets/stat-trend-down.svg'
import flat from './assets/stat-trend-flat.svg'
import './usage-stat.css'

type StatTrend = { change: number; meaning?: 'good' | 'bad' | 'neutral' }

type UsageStatProps = {
  label: string
  meta?: string
  size?: 'default' | 'compact'
  tone?: 'neutral' | 'warning' | 'danger'
} & (
  { state?: 'default'; value: number; trend?: StatTrend; href?: string }
  | { state: 'loading' | 'empty' | 'error'; value?: never; trend?: never; href?: never }
)

const numberFormat = new Intl.NumberFormat('en-GB')

function Trend({ change, meaning = 'neutral' }: StatTrend) {
  const icon = change > 0 ? up : change < 0 ? down : flat
  const amount = numberFormat.format(Math.abs(change))
  const description = change > 0 ? `Up ${amount}` : change < 0 ? `Down ${amount}` : 'No change'
  return <span className="usage-stat-trend" data-meaning={meaning}>
    <span className="usage-stat-icon" aria-hidden="true" style={{ '--stat-icon': `url("${icon}")` } as CSSProperties} />
    <span aria-hidden="true">{change > 0 ? '+' : change < 0 ? '−' : ''}{amount}</span>
    <span className="sr-only">{description} since the previous scan</span>
  </span>
}

export function UsageStat({ label, meta, state = 'default', size = 'default', tone = 'neutral', value, trend, href }: UsageStatProps) {
  const loading = state === 'loading'
  const detail = meta ?? (state === 'empty' ? 'Shown after the first scan'
    : state === 'error' ? 'Couldn’t count, run the scan again' : undefined)
  const status = state === 'empty' ? 'Not counted yet' : state === 'error' ? 'Couldn’t count' : 'Loading'
  const content = <>
    <span className="usage-stat-value">
      <span className="usage-stat-compact-dot" aria-hidden="true" />
      {loading ? <span className="usage-stat-skeleton" aria-hidden="true" />
        : value === undefined ? <span aria-hidden="true">–</span> : numberFormat.format(value)}
      {state === 'error' && <span className="usage-stat-icon usage-stat-error-icon" aria-hidden="true"
        style={{ '--stat-icon': `url("${alert}")` } as CSSProperties} />}
    </span>
    <span className="usage-stat-label">{label}</span>
    {state !== 'default' && <span className="sr-only">{status}</span>}
    {loading ? <span className="usage-stat-meta-skeleton" aria-hidden="true"><span className="usage-stat-skeleton" /><span className="usage-stat-skeleton" /></span>
      : detail && size === 'default' && <span className="usage-stat-meta" title={detail}>
        <span className="usage-stat-meta-dot" aria-hidden="true" /><span>{detail}</span>
      </span>}
    {trend && <Trend {...trend} />}
  </>
  const attributes = { className: 'usage-stat', 'data-state': state, 'data-tone': tone, 'data-size': size }
  return href ? <a {...attributes} href={href}>{content}</a> : <div {...attributes}>{content}</div>
}

import type { CSSProperties } from 'react'
import { healthStatus, type HealthCounts } from '../domain/health.ts'
import check from './assets/icon-check-circle.svg'
import alert from './assets/icon-alert-triangle.svg'
import clock from './assets/icon-clock.svg'
import './health-row.css'

type HealthRowProps = {
  area: string; compact?: boolean; showDecisions?: boolean
} & ({ state: 'scanning' | 'not-scanned'; counts?: never; selected?: never; onToggle?: never }
  | { state?: 'ready'; counts: HealthCounts; selected?: boolean; onToggle: () => void })

export function HealthRow(props: HealthRowProps) {
  const { area, compact = false, showDecisions = true } = props
  const ready = props.state !== 'scanning' && props.state !== 'not-scanned'
  const counts = ready ? props.counts : undefined
  const status = counts ? healthStatus(counts) : props.state === 'scanning' ? 'Scanning…' : 'Not scanned'
  const labels = ['fail', 'warning', 'decision']
  const values = counts ? [counts.fails, counts.warnings, counts.decisions] : []
  const name = area + ', ' + status + (counts ? ', ' + values.slice(0, showDecisions ? 3 : 2)
    .map((n, i) => n + ' ' + labels[i] + (n === 1 ? '' : 's')).join(', ') : ' yet')
  const content = <><span className="health-status-icon" aria-hidden="true" style={{
    '--health-icon': `url("${status === 'Healthy' ? check : status === 'Failing' ? alert : clock}")`,
  } as CSSProperties}>{status === 'Warnings' ? 'i' : ''}</span>
    <span className="health-area"><strong title={area}>{area}</strong><small>{status}</small></span>
    {(showDecisions ? labels : labels.slice(0, 2)).map((label, i) => <span className="health-count" data-count={label} key={label}>
      {props.state === 'scanning' ? <span className="health-skeleton" /> : counts ? values[i] : '–'}</span>)}</>
  const attrs = { className: 'health-row', 'data-status': status, 'data-compact': compact, 'aria-label': name }
  return <li>{ready ? <button {...attrs} type="button" aria-pressed={props.selected ?? false} onClick={props.onToggle}>{content}</button>
    : <div {...attrs}>{content}</div>}</li>
}

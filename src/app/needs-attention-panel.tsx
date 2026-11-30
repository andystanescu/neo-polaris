import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { FindingCategory, FindingGroup, HealthFinding } from '../domain/health.ts'
import { AttentionRow } from './attention-row.tsx'
import { OptionChip } from './option-chip.tsx'
import './needs-attention-panel.css'

const filters = { all: 'All', fails: 'Fails', warnings: 'Warnings', decisions: 'Decisions' } as const
const severities = ['fails', 'warnings', 'decisions'] as const
type Filter = keyof typeof filters
const categories = { all: 'All', foundations: 'Foundations', components: 'Components', patterns: 'Patterns', layouts: 'Layouts' } as const
const groups = { colour: 'Colour', size: 'Size', documentation: 'Documentation', other: 'Other' } as const

function moveFilter(event: KeyboardEvent<HTMLDivElement>) {
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
  const current = buttons.findIndex(button => button === event.target)
  if (current < 0) return
  let next: HTMLButtonElement | undefined
  switch (event.key) {
    case 'ArrowRight': case 'ArrowDown': next = buttons[(current + 1) % buttons.length]; break
    case 'ArrowLeft': case 'ArrowUp': next = buttons[(current - 1 + buttons.length) % buttons.length]; break
    case 'Home': next = buttons[0]; break
    case 'End': next = buttons.at(-1); break
    default: return
  }
  event.preventDefault()
  next?.click()
  next?.focus()
}

export function NeedsAttentionPanel({ findings, area, onClearArea, scanning, failed, contrastSummary }: {
  findings: readonly HealthFinding[] | undefined; area: string | undefined; onClearArea: () => void
  scanning: boolean; failed: boolean; contrastSummary?: ReactNode
}) {
  const id = useId()
  const categoryFilters = useRef<HTMLDivElement>(null)
  const [category, setCategory] = useState<FindingCategory | 'all'>('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [expanded, setExpanded] = useState(false)
  const scoped = (findings ?? []).filter(finding => category === 'all' || finding.category === category)
  const totals = { all: scoped.length, fails: 0, warnings: 0, decisions: 0 }
  for (const finding of scoped) totals[finding.severity]++
  const issues = scoped.filter(finding => filter === 'all' || filter === finding.severity)
    .sort((left, right) => severities.indexOf(left.severity) - severities.indexOf(right.severity) ||
      (right.affected ?? 1) - (left.affected ?? 1))
  const showContrast = (category === 'all' || category === 'foundations') && (filter === 'all' || filter === 'fails') && contrastSummary
  const itemLabel = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`
  const rows = (items: readonly HealthFinding[]) => items.map(({ id, severity, title, detail, location, href }) =>
    <AttentionRow key={id} severity={severity} title={title} detail={detail} location={location} href={href} />)

  return <section className="onboarding-panel needs-attention-panel" aria-labelledby={id + '-title'}>
    <header><h2 id={id + '-title'}>Needs attention</h2>{findings && <span className="setup-badge">{itemLabel(issues.length)}</span>}</header>
    {findings ? <>
      <div className="attention-filters" ref={categoryFilters} role="radiogroup" aria-label="Finding category" onKeyDown={moveFilter}>
        {(Object.keys(categories) as (FindingCategory | 'all')[]).map(key => <OptionChip key={key} radio label={categories[key]}
          selected={key === category} onSelect={() => { setCategory(key); setExpanded(false) }} />)}
      </div>
      <div className="attention-filters" role="radiogroup" aria-label="Finding severity" onKeyDown={moveFilter}>
        {(Object.keys(filters) as Filter[]).map(key => <OptionChip key={key} radio label={`${filters[key]} ${totals[key]}`}
          selected={key === filter} onSelect={() => { setFilter(key); setExpanded(false) }} />)}
      </div>
      {area && <div className="attention-area"><span>Health by area · {area}</span>
        <button type="button" onClick={() => {
          onClearArea()
          categoryFilters.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()
        }}>Clear area filter</button></div>}
      <span className="sr-only" role="status">{scanning ? 'Scanning workspace. ' : ''}{itemLabel(issues.length)} match the filters.</span>
      {issues.length === 0 && <p className="attention-empty">No findings match these filters.</p>}
      {(Object.keys(groups) as FindingGroup[]).map(group => {
        const items = issues.filter(finding => finding.group === group)
        const summary = group === 'colour' && showContrast
        if (items.length === 0 && !summary) return null
        const decisions = items.filter(finding => finding.severity === 'decisions')
        const visible = expanded ? items : [...items.filter(finding => finding.severity !== 'decisions'), ...decisions.slice(0, 3)]
        return <section className="attention-group" key={group} aria-labelledby={`${id}-${group}`}>
          <header><h3 id={`${id}-${group}`}>{groups[group]}</h3><span className="setup-badge">{items.length}</span></header>
          {visible.length > 0 && <ul className="attention-list" id={`${id}-${group}-items`}>{rows(visible)}</ul>}
          {decisions.length > 3 && <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
            aria-controls={`${id}-${group}-items`}>{expanded ? 'Show fewer decisions' : `Show all ${decisions.length} decisions`}</button>}
          {summary && <div className="attention-description">{contrastSummary}</div>}
        </section>
      })}
    </> : <p className="attention-empty" role="status">{failed ? 'The scan couldn’t finish. Use Run scan to try again.'
      : scanning ? 'Scanning the workspace…' : 'Findings appear after the first scan.'}</p>}
  </section>
}

import { useState, type ReactNode } from 'react'
import type { HistoryChange, HistoryDependency, HistoryValue } from '../domain/colour-history.ts'
import { OptionChip } from './option-chip.tsx'
import { VersionPicker, type VersionOption } from './version-picker.tsx'
import workspaceNode from './assets/history-workspace-node.png'
import versionNode from './assets/history-version-node.svg'
import savedNode from './assets/history-saved-node.svg'

export type HistoryVersion = {
  id: string; label: string; status: 'Saved' | 'Incomplete' | 'Unsaved' | 'Published'; date?: string
  current?: boolean; acknowledgedFailures?: number
}

export function HistoryBadge({ children, tone }: { children: ReactNode; tone?: string }) {
  return <span className="history-badge" data-tone={tone}>{children}</span>
}

export function formatHistoryDate(at: string) {
  return new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function HistoryVersionMarker({ status, outlineSaved = false }: { status: HistoryVersion['status']; outlineSaved?: boolean }) {
  const src = status === 'Unsaved' ? workspaceNode : outlineSaved && status !== 'Published' ? savedNode : versionNode
  return <img className="history-node" data-status={status} src={src} width={14} height={14} alt="" />
}

export function HistoryVersionHeading({ version, children }: {
  version: Pick<HistoryVersion, 'label' | 'status' | 'current'>; children?: ReactNode
}) {
  return <span className="history-version-title"><strong>{version.label}</strong><HistoryBadge tone={version.status}>{version.status}</HistoryBadge>
    {version.current && <HistoryBadge tone="current">Current</HistoryBadge>}{children}</span>
}

export function HistoryTimelineItem({ version, compare, onSelect }: {
  version: HistoryVersion; compare: 'from' | 'to' | undefined; onSelect: () => void
}) {
  return <li><button className="history-version" type="button" data-compare={compare}
    aria-pressed={compare === 'to'} onClick={onSelect}>
    <HistoryVersionMarker status={version.status} />
    <HistoryVersionHeading version={version}>{compare && <small>{compare === 'to' ? 'To' : 'From'}</small>}</HistoryVersionHeading>
    <small>{version.status === 'Published' ? `Published ${version.date}` : version.date ?? 'Working changes'}</small>
  </button></li>
}

export function HistoryCompareBar({ versions, from, to, custom, releaseComparison, onCompareReleases, onMode, onFrom, onTo }: {
  versions: readonly HistoryVersion[]; from?: HistoryVersion | undefined; to: HistoryVersion; custom: boolean
  releaseComparison: boolean; onCompareReleases?: (() => void) | undefined
  onMode: (custom: boolean) => void; onFrom: (id: string) => void; onTo: (id: string) => void
}) {
  const latest = versions.find(entry => entry.status === 'Published' && entry.current) ?? versions.find(entry => entry.status === 'Published')
  const options = versions.map(({ id, label, status, date }): VersionOption => ({ id, label,
    status: status === 'Published' ? id === latest?.id ? 'Latest' : 'Older' : 'Draft',
    meta: date ? `${status} · ${date}` : status === 'Unsaved' ? 'Working changes' : status,
  }))
  return <div className="history-compare">
    <div className="history-pickers">
      {custom ? <VersionPicker label="From version" size="small" versions={options.filter(entry => entry.id !== to.id)}
        selected={from?.id ?? ''} onChange={onFrom} /> : <div className="history-from-field"><span>From version</span><span className="history-from">
        {from ? <><strong>{from.label}</strong> <HistoryBadge tone={from.status}>{from.status}</HistoryBadge></> : 'First version'}
      </span></div>}
      <span className="history-arrow" aria-hidden="true" />
      <VersionPicker label="To version" size="small" versions={options} selected={to.id} onChange={onTo} />
    </div>
    {versions.length > 1 && <div className="history-chips" role="group" aria-label="Comparison mode">
      {onCompareReleases && <OptionChip label="Published releases" selected={releaseComparison} onSelect={onCompareReleases} />}
      <OptionChip label="Previous version" selected={!custom && !releaseComparison} onSelect={() => onMode(false)} />
      <OptionChip label="Any two versions" selected={custom} onSelect={() => onMode(true)} />
    </div>}
    <p>{from ? releaseComparison ? 'Net changes between published releases'
      : custom ? 'Net changes between the selected versions' : 'Compared with the previous version' : `Nothing before ${to.label}`}</p>
  </div>
}

export function HistoryChangeCount({ kind, count }: {
  kind: HistoryChange['kind'] | 'affected'; count: number
}) {
  return <div className="history-count"><dt><span className="history-change-icon" data-kind={kind} aria-hidden="true" />{kind}</dt>
    <dd>{count}</dd></div>
}

export function HistoryDiffGroup({ name, rows, derived, reveal, children }: {
  name: string; rows: number; derived?: boolean | undefined; reveal: number; children: ReactNode
}) {
  const [expanded, setExpanded] = useState(reveal >= 5)
  const showAll = rows <= 10 || expanded
  const content = Array.isArray(children) ? children : [children]
  return <details className="history-diff-group" open={!derived || reveal >= 0}>
    <summary><strong>{name}</strong><HistoryBadge>{rows}</HistoryBadge>{derived && <small>Derived</small>}</summary>
    <ul>{showAll ? content : content.slice(0, 5)}</ul>
    {rows > 10 && <button className="history-text-button" type="button" onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show fewer' : `Show all ${rows}`}
    </button>}
  </details>
}

export function HistoryDiffRow({ change, revision, selected, onSelect }: {
  change: HistoryChange; revision: string; selected: boolean; onSelect: () => void
}) {
  const mini = (value: HistoryValue | undefined) => value && <span className="history-mini-value">
    {value.colour && <span style={{ backgroundColor: value.colour }} />}<code>{value.label}</code>
  </span>
  return <li><button className="history-diff-row" type="button" aria-pressed={selected} onClick={onSelect}>
    <span className="history-change-icon" data-kind={change.kind} aria-hidden="true" />
    <span className="history-row-label"><code>{change.title}</code>
      <small>{[change.kind, change.context, revision, change.related?.length ? `${change.related.length} affected` : undefined].filter(Boolean).join(' · ')}</small></span>
    {change.group !== 'Documentation' && <span className="history-mini-compare">{mini(change.before)}
      {change.before && change.after && <span className="history-arrow" aria-hidden="true" />}{mini(change.after)}</span>}
    <span className="history-chevron" aria-hidden="true" />
  </button></li>
}

export function HistoryValueCompare({ before, after, from, to }: {
  before: HistoryValue | undefined; after: HistoryValue | undefined; from: string | undefined; to: string
}) {
  const side = (label: string, version: string | undefined, value: HistoryValue | undefined) => <div className="history-value">
    <p>{label}{version && ` · ${version}`}</p>
    {value?.colour && <span className="history-swatch" style={{ backgroundColor: value.colour }} />}
    <code>{value?.label ?? '—'}</code>{value?.detail && <small>{value.detail}</small>}
  </div>
  return <div className="history-value-compare">{side('Before', from, before)}<span className="history-arrow" aria-hidden="true" />
    {side('After', to, after)}</div>
}

export function HistoryDependencyRow({ dependency }: { dependency: HistoryDependency }) {
  return <li className="history-dependency">
    <span className="history-dependency-arrow" aria-hidden="true" /><HistoryBadge>{dependency.kind}</HistoryBadge>
    <strong>{dependency.name}</strong><code>v{dependency.version}</code><a href={dependency.href} aria-label={`Open ${dependency.name}`}>Open</a>
  </li>
}

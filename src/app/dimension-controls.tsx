import type { CSSProperties, ReactNode } from 'react'
import type { DimensionKind } from '../domain/dimensions.ts'
import { PalettePanel } from './palette-panel.tsx'
import lock from './assets/icon-lock.svg'
import unlock from './assets/icon-unlock.svg'

export function DimensionPanel({ title, count, children, className = '' }: {
  title: string; count?: string | number | undefined; children: ReactNode; className?: string
}) {
  const action = count === undefined ? undefined : <span className="setup-badge">{count}</span>
  return <PalettePanel title={title} action={action} className={`dimension-panel ${className}`}>{() => children}</PalettePanel>
}

export function DimensionRows({ rows, selected, max, kind, onSelect }: {
  rows: readonly { id: string; label: string; value: number; detail: string; used: number; locked?: boolean }[]
  selected?: string | undefined; max: number; kind?: DimensionKind; onSelect: (id: string) => void
}) {
  return <div className="dimension-table" role="table" aria-label="Dimension tokens" data-kind={kind}>
    <div role="row" className="dimension-columns">
      <span role="columnheader">Token</span><span role="columnheader">px</span><span role="columnheader">Step</span>
      <span role="columnheader" title={kind === 'radii' ? undefined : `Ruler fills at ${max}px`}>{kind === 'radii' ? 'Corner' : 'Ruler'}</span>
      <span role="columnheader">Used by</span>
    </div>
    {rows.map(row => <div key={row.id} role="row" className="dimension-row" data-selected={selected === row.id}
      data-search-target={encodeURIComponent(row.id)} tabIndex={-1}>
      <span role="cell"><button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected === row.id}><code>{row.label}</code></button></span>
      <strong role="cell">{row.value}</strong><code role="cell">{row.detail}</code>
      <span role="cell">{kind === 'radii' ? <span className="dimension-corner" aria-hidden="true"
        style={{ borderStartStartRadius: Math.min(row.value, 24) }} />
        : <span className="dimension-ruler" aria-hidden="true"><i style={{ inlineSize: (max > 0 ? Math.min(row.value / max * 100, 100) : 0) + '%' }} /></span>}</span>
      <span role="cell" className="dimension-row-usage">{row.used}{row.locked !== undefined &&
        <img src={row.locked ? lock : unlock} width="14" height="14" alt={row.locked ? 'Locked' : 'Unlocked'} />}</span>
    </div>)}
  </div>
}

export function DimensionPreview({ kind, value }: { kind: DimensionKind; value: number }) {
  return <div className="dimension-preview" data-kind={kind} style={{ '--dimension-preview': Math.min(value, 64) + 'px' } as CSSProperties}>
    {kind === 'radii' ? <div>Surface</div> : kind === 'sizes' ? <span>Control</span> : <><i /><i /></>}
  </div>
}

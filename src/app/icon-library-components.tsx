import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { ComplianceRow } from './compliance-row.tsx'
import { PalettePanel } from './palette-panel.tsx'
import { previewIconAtSize, type IconCheck } from './icon-svg.ts'
import upload from './assets/icon-file-upload.svg'
import { IconButton } from './icon-button.tsx'
import close from './assets/icon-x.svg'
import warning from './assets/icon-alert-triangle.svg'

export function IconPanel({ title, badge, children, className = '' }: { title: string; badge?: ReactNode; children: ReactNode; className?: string }) {
  return <PalettePanel title={title} className={'icons-panel ' + className}
    action={badge !== undefined && <span className="setup-badge">{badge}</span>}>{() => children}</PalettePanel>
}

export function IconGlyph({ svg, size = 24, tone }: { svg: string; size?: number | '100%'; tone?: string | undefined }) {
  const url = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")'
  return <span className="icon-library-glyph" aria-hidden="true" style={{ '--icon-glyph': url, width: size, height: size, color: tone } as CSSProperties} />
}

export function IconTile({ name, svg, status, selected, onSelect }: {
  name: string; svg: string; status: string; selected: boolean; onSelect: () => void
}) {
  return <button type="button" className="icon-library-tile" aria-pressed={selected} title={name} onClick={onSelect}>
    <IconGlyph svg={svg} /><span>{name}</span><small>{status}</small>
  </button>
}

export function IconKeyline({ svg, canvas, margin }: { svg: string; canvas: number; margin: number }) {
  return <div className="icon-library-keyline" aria-label={canvas + ' px grid with a ' + margin + ' px margin'} role="img"
    style={{ '--icon-margin': Math.min(50, margin / canvas * 100) + '%', '--icon-grid': 100 / canvas + '%' } as CSSProperties}>
    <IconGlyph svg={svg} size="100%" />
  </div>
}

export function IconChecks({ checks }: { checks: readonly IconCheck[] }) {
  return <ul className="semantic-compliance-list">{checks.map(check =>
    <ComplianceRow key={check.label} check={check.label} result={check.result} value={check.value} size="compact" />)}</ul>
}

export function FileUpload({ onFiles, busy, accept, title, hint }: {
  onFiles: (files: readonly File[]) => void; busy: boolean; accept: string; title: string; hint: string
}) {
  const id = useId()
  const [drag, setDrag] = useState(false)
  return <div className="icon-file-upload" data-drag={drag} onDragOver={event => { event.preventDefault(); setDrag(true) }}
    onDragLeave={() => setDrag(false)} onDrop={event => {
      event.preventDefault()
      setDrag(false)
      if (!busy) onFiles([...event.dataTransfer.files])
    }}>
    <span aria-hidden="true" className="file-upload-symbol" style={{ maskImage: 'url("' + upload + '")' }} />
    <strong>{busy ? 'Checking files…' : title}</strong>
    <p>{hint}</p>
    <input className="sr-only" id={id} type="file" accept={accept} multiple disabled={busy} onChange={event => {
      onFiles([...event.currentTarget.files ?? []])
      event.currentTarget.value = ''
    }} />
    <label className="onboarding-button" htmlFor={id}>Choose files</label>
  </div>
}

export function UsageActionRow({ title, detail, status, onRemove }: {
  title: string; detail: string; status: 'Draft' | 'Blocked'; onRemove: () => void
}) {
  return <div className="icon-action-row" data-state={status}>
    <div><strong>{title}</strong><p>{detail}</p><span className="setup-badge">{status}</span></div>
    <IconButton label={'Remove ' + title.toLowerCase()} onClick={onRemove}><img src={close} width={18} height={18} alt="" /></IconButton>
  </div>
}

export type IconIssue = { id: string; title: string; detail: string; suggestion: string; action: string; onClick: () => void }
export function IconIssues({ issues }: { issues: readonly IconIssue[] }) {
  if (!issues.length) return null
  return <section className="icon-issues">
    <h3>{issues.length} {issues.length === 1 ? 'thing' : 'things'} to look at</h3>
    <p>Changes stay in the workspace until you save and publish a version.</p>
    {issues.map(issue => <div key={issue.id} className="icon-issue">
      <span className="icon-issue-symbol" style={{ maskImage: 'url("' + warning + '")' }} aria-hidden="true" />
      <div><strong>{issue.title}</strong><p>{issue.detail}</p><p><b>Suggested fix:</b> {issue.suggestion}</p></div>
      <button className="onboarding-button" type="button" onClick={issue.onClick}>{issue.action}</button>
    </div>)}
  </section>
}

export function KeylineShape({ shape, count }: { shape: string; count: number }) {
  return <div data-shape={shape}><i aria-hidden="true" /><b>{shape}</b><small>{count} icons</small></div>
}

export function StrokeSamples({ svg, sizes, canvas, stroke, mode }: {
  svg: string; sizes: readonly number[]; canvas: number; stroke: number; mode: 'keep' | 'scale'
}) {
  return <section className="icon-stroke-sample">
    <h4>{mode === 'keep' ? 'Keep ' + stroke + ' at every size' : 'Scale with size'}</h4>
    <div className="icon-size-samples">{sizes.map(size => <div key={size}>
      <IconGlyph svg={previewIconAtSize(svg, size, mode === 'keep')} size={size} />
      <small>{size}px</small><small>{(mode === 'scale' ? stroke * size / canvas : stroke).toFixed(2)}</small>
    </div>)}</div>
  </section>
}

export function IconUsageStat({ value, label, detail }: { value: number; label: string; detail: string }) {
  return <div className="icon-usage-stat"><strong>{value}</strong><b>{label}</b><small>{detail}</small></div>
}

export function IconUsageBar({ label, value, total }: { label: string; value: number; total: number }) {
  const percent = total ? Math.round(100 * value / total) : 0
  return <div className="icon-usage-bar"><code>{label}</code><span style={{ '--fill': percent + '%' } as CSSProperties} aria-hidden="true" />
    <small>{value}</small><small>{percent}%</small></div>
}

export function IconDataRow({ name, svg, cells, selected, onSelect }: {
  name: string; svg: string; cells: ReactNode[]; selected: boolean; onSelect: () => void
}) {
  return <tr data-selected={selected}>
    <th scope="row"><button className="icon-data-name" type="button" aria-pressed={selected} onClick={onSelect}>
      <IconGlyph svg={svg} size={18} /><code>{name}</code>
    </button></th>
    {cells.map((cell, index) => <td key={index}>{cell}</td>)}
  </tr>
}

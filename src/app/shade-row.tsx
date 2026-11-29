import { useRef } from 'react'
import type { Shade } from '../domain/colours.ts'
import { contrastRatio } from '../domain/colours.ts'
import lock from './assets/icon-lock.svg'
import unlock from './assets/icon-unlock.svg'

export function ShadeContrast({ hex, background }: { hex: string | undefined; background: string }) {
  const ratio = hex ? contrastRatio(hex, background) : undefined
  if (ratio === undefined) return <span aria-label="Contrast unavailable">—</span>
  const rating = ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'Large' : 'Low'
  return <span className="shade-contrast"><code>{ratio.toFixed(2)}</code>
    <span className="setup-badge" data-rating={rating}>{rating}</span></span>
}

export function ShadeRow({ shade, hex, selected, locked, hasBase, onSelect, onEdit, onToggleLock }: {
  shade: Shade; hex: string | undefined; selected: boolean; locked: boolean; hasBase: boolean
  onSelect: () => void; onEdit: (hex: string) => void; onToggleLock: () => void
}) {
  const base = shade === 500
  const shadeButton = useRef<HTMLButtonElement>(null)
  const canToggleLock = !base && Boolean(hex) && (!locked || hasBase)
  return <tr className="shade-row" data-selected={selected} onClick={onSelect}>
    <th scope="row"><button ref={shadeButton} type="button" className="shade-select" aria-pressed={selected} onClick={onSelect}>
      <span className="shade-chip" data-missing={!hex} style={{ backgroundColor: hex }} aria-hidden="true" />
      <span className="sr-only">Shade </span>{shade}{base && <span className="setup-badge">Base</span>}
    </button></th>
    <td>{selected && !base && !locked ? <form key={hex} className="shade-edit" onSubmit={event => {
      event.preventDefault()
      const value = String(new FormData(event.currentTarget).get('hex')).toUpperCase()
      if (value !== hex?.toUpperCase()) {
        shadeButton.current?.focus()
        onEdit(value)
      }
    }}>
      <input name="hex" aria-label={`Shade ${shade} hex`} defaultValue={hex?.toUpperCase() ?? ''} placeholder="#RRGGBB"
        pattern="#[0-9A-Fa-f]{6}" required title="Enter a six-digit hex colour, then press Enter to set and lock the shade." />
      <button className="shade-apply" aria-label={`Set and lock shade ${shade}`} title="Set and lock shade" type="submit">✓</button>
    </form> : <code>{hex?.toUpperCase() ?? '—'}</code>}</td>
    <td><ShadeContrast hex={hex} background="#FFFFFF" /></td>
    <td><ShadeContrast hex={hex} background="#14213A" /></td>
    <td>{canToggleLock ? <button className="shade-lock" type="button" aria-label={`Lock shade ${shade}`}
      aria-pressed={locked} title={locked ? 'Unlock shade' : 'Lock shade'}
      onClick={event => { event.stopPropagation(); onSelect(); onToggleLock() }}>
      <img src={locked ? lock : unlock} width="16" height="16" alt="" />
    </button> : locked ? <img src={lock} width="16" height="16" alt="Locked until a base colour is set" /> : <span aria-hidden="true">—</span>}</td>
  </tr>
}

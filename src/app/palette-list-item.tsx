import type { Ref } from 'react'
import { displayPalette, shadeSteps, type Palette } from '../domain/colours.ts'

export function PaletteListItem({ palette, selected, focused, edited, compact = false, onSelect, itemRef }: {
  palette: Palette; selected: boolean; focused: boolean; edited: boolean; compact?: boolean
  onSelect: () => void; itemRef: Ref<HTMLLIElement>
}) {
  const count = shadeSteps.filter(shade => palette.shades[shade]).length
  const base = palette.shades[500]
  const status = !base || count < shadeSteps.length ? 'Partial' : edited ? 'Edited' : undefined
  const name = displayPalette(palette.id)
  const detail = base ? base.toUpperCase() + ' · ' + count + ' shades' : 'No 500 · ' + count + ' of 11 shades'
  return <li ref={itemRef} role="option" aria-selected={selected} aria-label={[name, detail, status].filter(Boolean).join(', ')}
    tabIndex={focused ? 0 : -1} onClick={onSelect} className="palette-item" data-compact={compact}>
    <div className="palette-title"><strong title={name}>{name}</strong>{status && <span className="setup-badge" data-partial={status === 'Partial'}>{status}</span>}</div>
    <code className="palette-detail">{detail}</code>
    <div className="palette-ramp" aria-hidden="true">{shadeSteps.map(shade =>
      <span key={shade} data-empty={!palette.shades[shade]} style={{ backgroundColor: palette.shades[shade] }} />)}</div>
  </li>
}

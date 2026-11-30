import type { Ref } from 'react'
import { paletteShadeSteps, type Palette } from '../domain/colours.ts'
import { PaletteOption } from './palette-panel.tsx'

export function PaletteListItem({ palette, name, selected, focused, edited, compact = false, onSelect, itemRef }: {
  palette: Palette; name: string; selected: boolean; focused: boolean; edited: boolean; compact?: boolean
  onSelect: () => void; itemRef: Ref<HTMLLIElement>
}) {
  const shadeSteps = paletteShadeSteps(palette)
  const count = shadeSteps.filter(shade => palette.shades[shade]).length
  const base = palette.shades[500]
  const status = !base || count < shadeSteps.length ? 'Partial' : edited ? 'Edited' : undefined
  const detail = base ? base.toUpperCase() + ' · ' + count + ' shades' : `No 500 · ${count} of ${shadeSteps.length} shades`
  return <PaletteOption name={name} detail={detail} accessibleBadge={status}
    badge={status && <span className="setup-badge" data-partial={status === 'Partial'}>{status}</span>}
    selected={selected} focused={focused} compact={compact} onSelect={onSelect} itemRef={itemRef}>
    <div className="palette-ramp" aria-hidden="true">{shadeSteps.map(shade =>
      <span key={shade} data-empty={!palette.shades[shade]} style={{ backgroundColor: palette.shades[shade] }} />)}</div>
  </PaletteOption>
}

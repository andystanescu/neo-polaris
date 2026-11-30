import { useRef } from 'react'
import { isShadeLocked, paletteShadeSteps, type Palette, type RampMethod, type Shade } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { ColourSwatch } from './colour-swatch.tsx'
import { ShadeRow } from './shade-row.tsx'

export function ColourRamp({ palette, locks, shade, method, onSelect, onEdit, onUnlock }: {
  palette: Palette; locks: ReadonlySet<ColourToken>; shade: Shade; method: RampMethod; onSelect: (shade: Shade) => void
  onEdit: (shade: Shade, hex: string) => void; onUnlock: (shade: Shade) => void
}) {
  const token = (shade: Shade): ColourToken => `colour.${palette.id}.${shade}`
  const buttons = useRef(new Map<Shade, HTMLButtonElement>())
  const base = palette.shades[500]
  const shadeSteps = paletteShadeSteps(palette)
  function locked(step: Shade) {
    return isShadeLocked(palette, step, locks)
  }
  const lockCount = shadeSteps.filter(locked).length
  const present = shadeSteps.filter(step => palette.shades[step]).length
  const imported = palette.shades[0] !== undefined && !locked(0)
  const generated = present - lockCount - Number(Boolean(base)) - Number(imported)
  const summary = [base ? 'Base' : 'No base', lockCount ? lockCount + ' locked' : '',
    imported ? '1 extra shade' : '', generated ? generated + ' generated' : '', present < shadeSteps.length ? (shadeSteps.length - present) + ' missing' : '']
    .filter(Boolean).join(' · ')
  return <>
    <div className="palette-ramp-heading"><h3 id="palette-swatches-heading">Generated ramp</h3><p>{summary}</p></div>
    <div className="palette-swatches" data-extra-shade={palette.shades[0] !== undefined} role="listbox" aria-labelledby="palette-swatches-heading"
      onKeyDown={event => {
        const index = shadeSteps.indexOf(shade)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? shadeSteps.length - 1
          : event.key === 'ArrowLeft' ? Math.max(0, index - 1)
          : event.key === 'ArrowRight' ? Math.min(shadeSteps.length - 1, index + 1) : undefined
        if (next === undefined) return
        event.preventDefault()
        const step = shadeSteps[next]!
        onSelect(step)
        buttons.current.get(step)?.focus()
      }}>
      {shadeSteps.map(step => <ColourSwatch key={step} shade={step} hex={palette.shades[step]} locked={locked(step)}
        selected={shade === step} token={token(step)} onSelect={() => onSelect(step)}
        buttonRef={element => { if (element) buttons.current.set(step, element); else buttons.current.delete(step) }} />)}
    </div>
    {locked(shade) && <p className="shade-lock-note"><strong>{shade} is locked to {palette.shades[shade]?.toUpperCase()}.</strong>
      {' '}{base ? 'Unlock it to edit the value.' : 'Set shade 500 before unlocking this shade.'}</p>}
    <div className="shade-table-wrap">
      <table className="shade-table" aria-label="Palette shades">
        <thead><tr><th scope="col">Shade</th><th scope="col">Hex</th><th scope="col">On white</th>
          <th scope="col">On navy 900</th><th scope="col">Lock</th></tr></thead>
        <tbody>{shadeSteps.map(step => {
          const value = palette.shades[step]
          return <ShadeRow key={step} shade={step} hex={value} selected={step === shade} locked={locked(step)}
            hasBase={Boolean(base)} onSelect={() => onSelect(step)} onEdit={hex => onEdit(step, hex)}
            onToggleLock={() => { if (locked(step)) onUnlock(step); else if (value) onEdit(step, value) }} />
        })}</tbody>
      </table>
    </div>
    <p className="shade-note">Generated in {method === 'oklch' ? 'OKLCH' : 'sRGB'} from the 500 shade. Contrast ratios use white (#FFFFFF) and navy 900 (#14213A).
      AA is at least 4.5:1. Large text is at least 3:1.</p>
  </>
}

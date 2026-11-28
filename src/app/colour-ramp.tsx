import { useRef, useState, type FormEvent } from 'react'
import { contrastRatio, shadeSteps, type Palette, type Shade } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { ColourSwatch } from './colour-swatch.tsx'
import { TextInput } from './form-fields.tsx'

export function ColourRamp({ palette, locks, target, onEdit, onUnlock }: {
  palette: Palette; locks: ReadonlySet<ColourToken>; target: string | undefined
  onEdit: (shade: Shade, hex: string) => void; onUnlock: (shade: Shade) => void
}) {
  const token = (shade: Shade): ColourToken => `colour.${palette.id}.${shade}`
  const [shade, setShade] = useState<Shade>(shadeSteps.find(step => encodeURIComponent(token(step)) === target) ?? 500)
  const buttons = useRef(new Map<Shade, HTMLButtonElement>())
  const base = palette.shades[500]
  function locked(step: Shade) {
    return step !== 500 && Boolean(palette.shades[step]) && (!base || locks.has(token(step)))
  }
  const lockCount = shadeSteps.filter(locked).length
  const present = shadeSteps.filter(step => palette.shades[step]).length
  const generated = present - lockCount - Number(Boolean(base))
  const summary = [base ? 'Base' : 'No base', lockCount ? lockCount + ' locked' : '',
    generated ? generated + ' generated' : '', present < shadeSteps.length ? (shadeSteps.length - present) + ' missing' : '']
    .filter(Boolean).join(' · ')
  const hex = palette.shades[shade]
  const white = hex && contrastRatio(hex, '#FFFFFF')
  const navy = hex && contrastRatio(hex, '#14213A')

  function saveShade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onEdit(shade, String(new FormData(event.currentTarget).get('hex')).toUpperCase())
  }
  return <>
    <div className="palette-ramp-heading"><h3 id="palette-swatches-heading">Generated ramp</h3><p>{summary}</p></div>
    <div className="palette-swatches" role="listbox" aria-labelledby="palette-swatches-heading"
      onKeyDown={event => {
        const index = shadeSteps.indexOf(shade)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? shadeSteps.length - 1
          : event.key === 'ArrowLeft' ? Math.max(0, index - 1)
          : event.key === 'ArrowRight' ? Math.min(shadeSteps.length - 1, index + 1) : undefined
        if (next === undefined) return
        event.preventDefault()
        const step = shadeSteps[next]!
        setShade(step)
        buttons.current.get(step)?.focus()
      }}>
      {shadeSteps.map(step => <ColourSwatch key={step} shade={step} hex={palette.shades[step]} locked={locked(step)}
        selected={shade === step} token={token(step)} onSelect={() => setShade(step)}
        buttonRef={element => { if (element) buttons.current.set(step, element); else buttons.current.delete(step) }} />)}
    </div>
    <section className="palette-shade-editor" aria-label={'Shade ' + shade}>
      <h3>Shade {shade}</h3>
      {hex && <p><code>{hex.toUpperCase()}</code>{white && navy && ` · White ${white.toFixed(2)}:1 · Navy ${navy.toFixed(2)}:1`}</p>}
      {shade === 500 ? <p>Edit the base colour above to regenerate the ramp.</p> :
        <form className="palette-form" key={shade + ':' + hex} onSubmit={saveShade}>
          <TextInput label={'Shade ' + shade + ' hex'} name="hex" defaultValue={hex ?? ''} required
            pattern="#[0-9a-fA-F]{6}" placeholder="#F97316" error={undefined} />
          <div className="onboarding-actions">
            <button className="onboarding-button" type="submit">Set and lock shade</button>
            {locked(shade) && base && <button className="onboarding-button" type="button" onClick={() => onUnlock(shade)}>Unlock shade</button>}
          </div>
        </form>}
    </section>
  </>
}

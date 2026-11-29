import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { hexToOklch, normaliseHex } from '../domain/colours.ts'
import { ColourPicker, hexError } from './colour-picker.tsx'
import { TextInput } from './form-fields.tsx'
import { IconButton } from './icon-button.tsx'
import pipette from './assets/icon-pipette.svg'
import './colour-input.css'

type EyeDropperWindow = Window & {
  EyeDropper?: new () => { open(options: { signal: AbortSignal }): Promise<{ sRGBHex: string }> }
}

export function ColourInput({ label, value, onChange, helper, context, disabled, name, required, showOklch = true }: {
  label: string; value: string; onChange: (hex: string) => void
  helper?: string; context?: string; disabled?: boolean; name?: string; required?: boolean; showOklch?: boolean
}) {
  const id = useId() + '-picker'
  const anchor = '--colour-' + id.replace(/[^a-z0-9_-]/gi, '')
  const popup = useRef<HTMLDivElement>(null)
  const swatch = useRef<HTMLButtonElement>(null)
  const sampling = useRef<AbortController>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  const current = normaliseHex(value)
  const preview = normaliseHex(text ?? '') ?? current
  const channels = showOklch && preview ? hexToOklch(preview) : undefined
  const EyeDropper = (window as EyeDropperWindow).EyeDropper
  const decimal = (value: number) => value.toFixed(2).replace(/^0(?=\.)/, '')

  useEffect(() => () => sampling.current?.abort(), [])

  function apply(hex: string) {
    setText(undefined)
    setInvalid(false)
    if (hex !== current) onChange(hex)
  }

  function commit() {
    if (text === undefined) return
    const hex = normaliseHex(text)
    if (hex) apply(hex)
    else setInvalid(true)
  }

  function closePicker() {
    popup.current?.hidePopover()
    swatch.current?.focus()
  }

  async function useEyedropper() {
    if (!EyeDropper) return
    sampling.current?.abort()
    const controller = new AbortController()
    sampling.current = controller
    try {
      const result = await new EyeDropper().open({ signal: controller.signal })
      const hex = normaliseHex(result.sRGBHex)
      if (hex && !controller.signal.aborted) apply(hex)
    } catch { /* Dismissing the browser eyedropper leaves the current colour in place. */ }
  }

  return <div className="colour-input" style={{ '--picker-anchor': anchor } as CSSProperties}>
    <TextInput label={label} name={name} value={text ?? current ?? value} placeholder="#RRGGBB" autoComplete="off" spellCheck={false}
      disabled={disabled} required={required} pattern={required ? '#?(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})' : undefined}
      error={invalid ? hexError : undefined} {...(helper ? { helper } : {})}
      onInvalid={event => { event.preventDefault(); setInvalid(true); event.currentTarget.focus() }}
      onChange={event => { setText(event.currentTarget.value); setInvalid(false) }}
      onBlur={commit}
      onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); commit() }
        if (event.key === 'Escape') { setText(undefined); setInvalid(false) }
      }}
      leadingAccessory={<button ref={swatch} className="colour-input-swatch" type="button" disabled={disabled}
        aria-label={`Open colour picker, current ${current ?? (value || 'unset')}`} aria-haspopup="dialog" aria-expanded={open}
        aria-controls={id} popoverTarget={id} style={{ backgroundColor: preview ?? value }} />}
      accessory={<>
        {channels && <code className="colour-input-readout" title="OKLCH">
          L {decimal(channels.lightness)} C {decimal(channels.chroma)} H {Math.round(channels.hue)}
        </code>}
        {EyeDropper && <span className="colour-input-eyedropper">
          <IconButton label="Pick colour from screen" disabled={disabled} onClick={useEyedropper}>
            <img src={pipette} alt="" width="18" height="18" />
          </IconButton>
        </span>}
      </>} />
    <div className="colour-picker-popup" ref={popup} id={id} popover="auto" role="dialog"
      aria-label={`Choose ${label.toLowerCase()}`} onToggle={event => setOpen(event.currentTarget.matches(':popover-open'))}>
      {open && <ColourPicker id={id} label={label} context={context} value={current ?? '#000000'} onCancel={closePicker}
        onApply={hex => { apply(hex); closePicker() }} />}
    </div>
  </div>
}

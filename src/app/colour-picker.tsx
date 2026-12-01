import { useState, type CSSProperties, type PointerEvent } from 'react'
import { normaliseHex } from '../domain/colours.ts'
import { SelectControl } from './form-fields.tsx'

type Hsv = { hue: number; saturation: number; brightness: number }
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const rgb = (hex: string) => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
const asHex = (channels: number[]) => '#' + channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('').toUpperCase()

function toHsv(hex: string): Hsv {
  const [red, green, blue] = rgb(hex).map(channel => channel / 255) as [number, number, number]
  const brightness = Math.max(red, green, blue)
  const delta = brightness - Math.min(red, green, blue)
  const sector = delta === 0 ? 0 : brightness === red ? (green - blue) / delta
    : brightness === green ? (blue - red) / delta + 2 : (red - green) / delta + 4
  return { hue: (sector * 60 + 360) % 360, saturation: brightness === 0 ? 0 : delta / brightness, brightness }
}

function fromHsv({ hue, saturation, brightness }: Hsv) {
  return asHex([5, 3, 1].map(offset => {
    const sector = (offset + hue / 60) % 6
    return (brightness - brightness * saturation * Math.max(0, Math.min(sector, 4 - sector, 1))) * 255
  }))
}

function readRgb(text: string) {
  const channels = text.trim().match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/)?.slice(1).map(Number)
  return channels?.every(channel => channel <= 255) ? asHex(channels) : undefined
}

export const hexError = 'Enter a 3- or 6-digit hex colour, such as #F97316.'

export function ColourPicker({ id, label, context, value, onApply, onCancel }: {
  id: string; label: string; context: string | undefined; value: string
  onApply: (hex: string) => void; onCancel: () => void
}) {
  const [colour, setColour] = useState(() => toHsv(value))
  const [format, setFormat] = useState<'HEX' | 'RGB'>('HEX')
  const [text, setText] = useState<string>()
  const hex = fromHsv(colour)
  const parse = format === 'HEX' ? normaliseHex : readRgb
  const valid = text === undefined ? hex : parse(text)

  function adjust(next: Partial<Hsv>) {
    setColour(previous => ({ ...previous, ...next }))
    setText(undefined)
  }

  function pick(event: PointerEvent<HTMLDivElement>) {
    const area = event.currentTarget.getBoundingClientRect()
    adjust({ saturation: clamp((event.clientX - area.left) / area.width), brightness: 1 - clamp((event.clientY - area.top) / area.height) })
  }

  return <>
    <div className="colour-picker-heading"><h3 id={id + '-heading'}>{label}</h3>{context && <small>{context}</small>}</div>
    <div className="colour-picker-plane" aria-hidden="true" style={{
      '--picker-hue': colour.hue, '--picker-hex': hex,
      '--picker-x': `${colour.saturation * 100}%`, '--picker-y': `${(1 - colour.brightness) * 100}%`,
    } as CSSProperties}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        pick(event)
      }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event) }}>
      <span />
    </div>
    <div className="colour-picker-keyboard">
      {(['saturation', 'brightness'] as const).map(key => <label key={key}>
        {key === 'saturation' ? 'Saturation' : 'Brightness'}
        <input type="range" min={0} max={100} value={Math.round(colour[key] * 100)}
          onChange={event => adjust({ [key]: event.currentTarget.valueAsNumber / 100 })}
          onKeyDown={event => {
            if (!event.shiftKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
            event.preventDefault()
            const direction = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1
            adjust({ [key]: clamp((Math.round(colour[key] * 100) + direction * 10) / 100) })
          }} />
      </label>)}
    </div>
    <input className="colour-picker-hue" type="range" aria-label="Hue" min={0} max={360} value={Math.round(colour.hue)}
      style={{ '--picker-hue': colour.hue } as CSSProperties} onChange={event => adjust({ hue: event.currentTarget.valueAsNumber })} />
    <div className="colour-picker-entry">
      <SelectControl aria-label="Colour format" value={format} onChange={event => {
        setFormat(event.currentTarget.value === 'RGB' ? 'RGB' : 'HEX')
        setText(undefined)
      }}><option>HEX</option><option>RGB</option></SelectControl>
      <input aria-label={format === 'HEX' ? 'Hex colour' : 'RGB colour'} type="text" spellCheck={false} autoFocus
        value={text ?? (format === 'HEX' ? hex : rgb(hex).join(', '))}
        aria-invalid={!valid || undefined} aria-describedby={!valid ? id + '-error' : undefined}
        onChange={event => {
          const next = event.currentTarget.value
          setText(next)
          const nextHex = parse(next)
          if (nextHex) setColour(toHsv(nextHex))
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (valid) onApply(valid)
        }} />
    </div>
    {!valid && <p id={id + '-error'} className="colour-picker-error" role="status">
      {format === 'HEX' ? hexError : 'Enter three numbers from 0 to 255 separated by commas.'}
    </p>}
    <div className="colour-picker-actions">
      <button type="button" className="onboarding-button" onClick={onCancel}>Cancel</button>
      <button type="button" className="onboarding-button" data-primary="true" disabled={!valid}
        onClick={() => { if (valid) onApply(valid) }}>Apply</button>
    </div>
  </>
}

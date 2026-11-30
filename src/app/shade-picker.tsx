import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { contrastRatio, displayPalette, paletteShadeSteps, primitiveShadeSteps, type Palette, type Shade } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { primitiveShadeLabel } from './token-mapping-row.tsx'
import './shade-picker.css'

const nearestToBase = [...primitiveShadeSteps].sort((a, b) => Math.abs(a - 500) - Math.abs(b - 500))

type ShadePickerProps = {
  label: string
  title: string
  fieldValue: string
  fieldColour: string | undefined
  palettes: readonly Palette[]
  names?: Readonly<Partial<Record<string, string>>>
  current: ColourToken | undefined
  fallback: ColourToken | undefined
  previous: string | undefined
  pair: { label: string; colour: string | undefined; threshold: number; exempt: boolean } | undefined
  size?: 'default' | 'wide'
  readOnly?: boolean
  popoverId?: string
  onChoose: (token: ColourToken) => void
}

export function ShadePicker({ label, title, fieldValue, fieldColour, palettes, names, current, fallback, previous,
  pair, size = 'default', readOnly = false, popoverId, onChoose }: ShadePickerProps) {
  const internalId = useId()
  const id = popoverId ?? internalId
  const button = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [activePalette, setActivePalette] = useState<string>()
  const [focused, setFocused] = useState<Shade>()
  const palette = palettes.find(item => item.id === activePalette) ?? palettes[0]
  const rows = palette ? paletteShadeSteps(palette).map(shade => {
    const token = `colour.${palette.id}.${shade}` as const
    const colour = palette.shades[shade]
    const ratio = colour && pair?.colour ? contrastRatio(colour, pair.colour) : undefined
    const rating = ratio === undefined ? '—' : pair?.exempt ? 'Exempt' : ratio >= (pair?.threshold ?? 0) ? 'AA' : ratio >= 3 ? 'Large' : 'Fail'
    return { shade, token, colour, ratio, rating, selected: token === current, disabled: !colour || (readOnly && token !== current) }
  }) : []
  const focusable = rows.filter(row => !row.disabled)
  const activeRow = focusable.find(row => row.shade === focused) ?? focusable.find(row => row.selected) ?? focusable[0]
  const currentPalette = palettes.find(item => current?.startsWith(`colour.${item.id}.`) &&
    paletteShadeSteps(item).some(shade => current === `colour.${item.id}.${shade}`))
  const selectedRatio = fieldColour && pair?.colour ? contrastRatio(fieldColour, pair.colour) : undefined
  const failing = selectedRatio !== undefined && pair && !pair.exempt && selectedRatio < pair.threshold
  const missingCurrent = Boolean(current && !fieldColour)
  const defined = rows.filter(row => row.colour).length
  const partial = rows.length > defined
  const currentLabel = current ? primitiveShadeLabel(current, names) : fieldValue

  useLayoutEffect(() => {
    const panel = popup.current, trigger = button.current
    if (!open || !panel || !trigger) return
    function place() {
      if (!panel || !trigger) return
      const rect = trigger.getBoundingClientRect()
      const gap = 4, gutter = 8
      panel.style.setProperty('--shade-width', `${rect.width}px`)
      const above = rect.top - gap - gutter
      const below = window.innerHeight - rect.bottom - gap - gutter
      const height = panel.scrollHeight - (list.current?.clientHeight ?? 0) + (list.current?.scrollHeight ?? 0)
      const flip = below < height && above > below
      panel.dataset.placement = flip ? 'above' : 'below'
      panel.style.setProperty('--shade-left', `${Math.max(gutter, Math.min(rect.left, document.documentElement.clientWidth - panel.offsetWidth - gutter))}px`)
      panel.style.setProperty('--shade-top', flip ? 'auto' : `${rect.bottom + gap}px`)
      panel.style.setProperty('--shade-bottom', flip ? `${window.innerHeight - rect.top + gap}px` : 'auto')
      panel.style.setProperty('--shade-available', `${Math.max(0, flip ? above : below)}px`)
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, activePalette, pair?.label, previous, failing, missingCurrent, partial])

  useLayoutEffect(() => {
    if (!open) return
    close.current?.focus({ preventScroll: true })
    const shades = list.current
    const currentRow = shades?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!shades || !currentRow) return
    const top = currentRow.offsetTop, bottom = top + currentRow.offsetHeight
    if (top < shades.scrollTop) shades.scrollTop = top
    else if (bottom > shades.scrollTop + shades.clientHeight) shades.scrollTop = bottom - shades.clientHeight
  }, [open])

  function dismiss() {
    popup.current?.hidePopover()
    button.current?.focus({ preventScroll: true })
  }

  function moveShade(event: KeyboardEvent<HTMLDivElement>) {
    const { key, currentTarget, target } = event
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return
    const options = [...currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const index = options.findIndex(option => option === target)
    if (index < 0) return
    event.preventDefault()
    const next = key === 'Home' ? 0 : key === 'End' ? options.length - 1
      : key === 'ArrowUp' ? Math.max(0, index - 1) : Math.min(options.length - 1, index + 1)
    options[next]?.focus()
  }

  return <div className="shade-picker-field">
    <span id={id + '-label'}>{label}</span>
    <button ref={button} type="button" className="shade-picker-trigger" popoverTarget={id}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={id} aria-labelledby={`${id}-label ${id}-value`}>
      <span className="shade-picker-field-swatch" data-missing={!fieldColour} style={{ backgroundColor: fieldColour }} aria-hidden="true" />
      <code id={id + '-value'} title={fieldValue}>{fieldValue}</code>
      <span className="select-chevron" aria-hidden="true" />
    </button>
    <div ref={popup} id={id} popover="auto" role="dialog" aria-labelledby={id + '-title'} className="shade-picker-popup" data-size={size} data-ready={open}
      onToggle={event => {
        const showing = event.currentTarget.matches(':popover-open')
        if (showing) {
          setActivePalette(currentPalette?.id ?? palettes.find(item => paletteShadeSteps(item).some(shade => fallback === `colour.${item.id}.${shade}`))?.id)
          setFocused(undefined)
        }
        setOpen(showing)
      }} onKeyDown={event => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        event.preventDefault()
        dismiss()
      }}>
      {open && <>
        <header className="shade-picker-header">
          <div>
            <h3 id={id + '-title'} title={title}>{title}</h3>
            <p>{pair ? `On ${pair.label} · ${pair.exempt ? 'Exempt' : `${pair.threshold}:1 needed`}` : 'No paired background'}</p>
          </div>
          <button type="button" className="shade-picker-close" ref={close} aria-label="Close shade picker" onClick={dismiss}>
            <span className="shade-picker-icon shade-picker-x" aria-hidden="true" />
          </button>
        </header>
        {palettes.length > 0 && <div role="radiogroup" aria-label="Palettes" className="shade-picker-palettes">
          {palettes.map(item => {
            const name = names && Object.hasOwn(names, item.id) ? names[item.id] : undefined
            const representative = nearestToBase.map(shade => item.shades[shade]).find(Boolean)
            return <label key={item.id} title={name ?? displayPalette(item.id)}>
              <input type="radio" className="sr-only" name={id + '-palette'} checked={item.id === palette?.id}
                onChange={() => { setActivePalette(item.id); setFocused(undefined) }} />
              <span className="shade-picker-dot" style={{ backgroundColor: representative }} aria-hidden="true" />
              <span>{name ?? displayPalette(item.id)}</span>
            </label>
          })}
        </div>}
        {rows.length ? <div ref={list} className="shade-picker-list" role="listbox" aria-label="Shades" onKeyDown={moveShade}
          tabIndex={activeRow ? undefined : 0}>
          {rows.map(row => {
            const name = primitiveShadeLabel(row.token, names)
            const ratio = row.ratio === undefined ? '—' : `${row.ratio.toFixed(2)}:1`
            const description = row.colour ? `${name}, ${row.ratio === undefined ? 'contrast unavailable' : `${row.ratio.toFixed(2)} to 1 on ${pair?.label}, ${row.rating}`}`
              : `${name}, not set, unavailable`
            return <button key={row.shade} type="button" role="option" className="shade-picker-option" aria-label={description}
              aria-selected={row.selected} aria-disabled={row.disabled} disabled={row.disabled} tabIndex={row === activeRow ? 0 : -1}
              data-missing={!row.colour} onFocus={() => setFocused(row.shade)} onClick={() => {
                if (!readOnly && row.token !== current) onChoose(row.token)
                dismiss()
              }}>
              <span className="shade-picker-option-swatch" style={{ backgroundColor: row.colour }} aria-hidden="true" />
              <code className="shade-picker-name" title={name}><span>{name.slice(0, name.lastIndexOf('/'))}</span>{name.slice(name.lastIndexOf('/'))}</code>
              {size === 'wide' && <code className="shade-picker-hex">{row.colour?.toUpperCase() ?? '—'}</code>}
              <code className="shade-picker-ratio">{ratio}</code>
              <span className="shade-picker-rating" data-rating={row.rating}>{row.colour ? row.rating : 'Not set'}</span>
              {row.selected && <span className="shade-picker-icon shade-picker-check" aria-hidden="true" />}
            </button>
          })}
        </div> : <p className="shade-picker-empty">No primitive palettes yet.</p>}
        <div className="shade-picker-footer" aria-live="polite">
          {(readOnly || failing || missingCurrent || partial || previous) && <span className={`shade-picker-icon ${readOnly ? 'shade-picker-lock'
            : failing || missingCurrent || partial ? 'shade-picker-alert' : 'shade-picker-info'}`} aria-hidden="true" />}
          <p>{readOnly ? 'View only. Ask an editor to change this mapping.' : <>
            {missingCurrent ? `${currentLabel} is missing. Choose an available shade to save.`
              : failing ? `${currentLabel} is below ${pair?.threshold}:1. Saved contrast warnings appear on Home.`
              : previous ? `Changed from ${previous} to ${currentLabel}. Save to keep the change.`
              : `Picking a shade is an unsaved change. Current ${currentLabel}.`}
            {partial && <> {defined} of {rows.length} shades are set. Add missing shades in Primitives.</>}
          </>}</p>
        </div>
      </>}
    </div>
  </div>
}

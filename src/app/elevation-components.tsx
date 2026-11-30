import { useState, type CSSProperties } from 'react'
import { elevationChecks, elevationColourOptions, elevationPath, elevationSurfaceLabel, darkSurfaceColor, shadowCss,
  type ElevationEntry, type ShadowLayer } from '../domain/elevation.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { HistoryBadge } from './history-components.tsx'
import { NumberInput, SelectInput } from './form-fields.tsx'
import { IconButton } from './icon-button.tsx'
import { PalettePanel } from './palette-panel.tsx'
import eye from './assets/eye.svg'
import eyeOff from './assets/icon-eye-off.svg'
import trash from './assets/icon-trash.svg'
import grip from './assets/icon-doc-grip.svg'
import layers from './assets/icon-layers.svg'

export type ElevationColours = Readonly<Record<string, string | undefined>>

export function ShadowNumberField({ label, unit, value, min, max, step = 'any', onValue }: {
  label: string; unit: string; value: number; min?: number; max?: number; step?: number | 'any'; onValue: (value: number) => void
}) {
  const [editing, setEditing] = useState<string>()
  return <NumberInput label={label} unit={unit} value={editing ?? value} min={min} max={max} step={step} error={undefined}
    aria-valuetext={value + (unit === 'px' ? ' pixels' : unit)}
    onFocus={event => setEditing(event.currentTarget.value)} onBlur={() => setEditing(undefined)}
    onChange={event => {
      setEditing(event.currentTarget.value)
      const number = event.currentTarget.valueAsNumber
      if (Number.isFinite(number)) onValue(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, number)))
    }} />
}

export function ShadowLayerEditor({ layer, index, colours, removable, onChange, onDelete, onMove }: {
  layer: ShadowLayer; index: number; colours: ElevationColours; removable: boolean
  onChange: (layer: ShadowLayer) => void; onDelete: () => void; onMove: (from: number, to: number) => void
}) {
  const options = elevationColourOptions(colours)
  const name = 'Layer ' + (index + 1)
  const [editColour, setEditColour] = useState(false)
  return <fieldset className="elevation-layer" data-hidden={layer.hidden || undefined} data-layer-index={index}
    onDragOver={event => { if (event.dataTransfer.types.includes('application/x-polaris-shadow-layer')) event.preventDefault() }}
    onDrop={event => {
      const source = event.dataTransfer.getData('application/x-polaris-shadow-layer')
      if (source) { event.preventDefault(); onMove(Number(source), index) }
    }}>
    <legend className="sr-only">{name}</legend>
    <div className="elevation-layer-header">
      <IconButton label={'Reorder ' + name + ' with Alt and arrow keys'} draggable
        onDragStart={event => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('application/x-polaris-shadow-layer', String(index))
        }} onKeyDown={event => {
          if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault()
          const next = index + (event.key === 'ArrowUp' ? -1 : 1)
          const editor = event.currentTarget.closest('fieldset')?.parentElement
          onMove(index, next)
          requestAnimationFrame(() => editor?.querySelector<HTMLButtonElement>(`[data-layer-index="${next}"] button[draggable]`)?.focus())
        }}><img src={grip} alt="" width="16" height="16" /></IconButton>
      <strong>{name}</strong>
      <button type="button" className="elevation-colour-toggle" aria-label={'Edit colour and opacity for ' + name}
        aria-expanded={editColour} onClick={() => setEditColour(!editColour)}>
        <i aria-hidden="true" style={{ backgroundColor: colours[layer.colour] ?? layer.colour }} />
        <code>{elevationSurfaceLabel(layer.colour)}</code><span>{layer.opacity}%</span>
      </button>
      <IconButton label={(layer.hidden ? 'Show ' : 'Hide ') + name}
        onClick={() => onChange({ ...layer, hidden: !layer.hidden })}>
        <img src={layer.hidden ? eyeOff : eye} alt="" width="16" height="16" />
      </IconButton>
      <IconButton label={'Delete ' + name} disabled={!removable} disabledReason="A raised level needs a layer."
        onClick={onDelete}><img src={trash} alt="" width="16" height="16" /></IconButton>
    </div>
    <div className="elevation-metrics">
      {(['x', 'y', 'blur', 'spread'] as const).map(field => <ShadowNumberField key={field}
        label={field.length === 1 ? field.toUpperCase() : field[0]!.toUpperCase() + field.slice(1)}
        unit="px" {...(field === 'blur' ? { min: 0 } : {})} value={layer[field]}
        onValue={value => onChange({ ...layer, [field]: value })} />)}
    </div>
    {editColour && <div className="elevation-layer-colour">
      <SelectInput label="Shadow colour" value={layer.colour} onChange={event => onChange({ ...layer, colour: event.currentTarget.value })}>
        {!options.some(([id]) => id === layer.colour) && <option value={layer.colour}>{layer.colour} (imported)</option>}
        {options.map(([id]) => <option key={id} value={id}>{elevationSurfaceLabel(id)}</option>)}
      </SelectInput>
      <ShadowNumberField label="Opacity" unit="%" min={0} max={100} value={layer.opacity}
        onValue={opacity => onChange({ ...layer, opacity })} />
    </div>}
  </fieldset>
}

export function ElevationSamples({ entry, colours, mode, usage }: {
  entry: ElevationEntry; colours: ElevationColours; mode: 'light' | 'dark'; usage: number
}) {
  const style = {
    '--elevation-shadow': shadowCss(entry, colours, mode),
    '--elevation-surface': mode === 'dark' && entry.darkSurface ? darkSurfaceColor(entry, colours) : undefined,
  } as CSSProperties
  return <div className="elevation-mode">
    <h3>{mode === 'light' ? 'Light' : 'Dark'}</h3>
    <div className="elevation-samples" data-mode={mode} style={style}>
      <div className="elevation-sample elevation-sample-card">
        <HistoryBadge tone="Published">Published</HistoryBadge>
        <strong>Button</strong>
        <small>v1.3 · 12 variants</small>
      </div>
      <ul aria-label="Example version menu" className="elevation-sample elevation-sample-menu">
        {['Duplicate version', 'Compare', 'Restore'].map(item => <li key={item}><img src={layers} width="16" height="16" alt="" />{item}</li>)}
      </ul>
      <div className="elevation-sample elevation-sample-dialog">
        <strong>Publish version 1.4?</strong>
        <small>{usage ? usage + ' library ' + (usage === 1 ? 'item uses' : 'items use') + ' this token.' : 'No library items use this token yet.'}</small>
        <div aria-hidden="true"><span>Cancel</span><b>Publish</b></div>
      </div>
    </div>
  </div>
}

export function ElevationPreview({ entry, entries, colours, usage, mode = 'both' }: {
  entry: ElevationEntry | undefined; entries: readonly ElevationEntry[]; colours: ElevationColours
  usage: number; mode?: 'light' | 'dark' | 'both'
}) {
  const checks = entry ? elevationChecks(entry, entries, colours) : []
  const state = checks.map(check => check.label + ': ' + check.result).join('. ')
  return <PalettePanel title="Preview" className="elevation-preview"
    action={entry && <span className="setup-badge">{entry.level === undefined ? entry.name : 'Level ' + entry.level}</span>}>
    {() => entry ? <>
      <div className="elevation-preview-modes" data-dual={mode === 'both'}>
        {mode !== 'dark' && <ElevationSamples mode="light" entry={entry} colours={colours} usage={usage} />}
        {mode !== 'light' && <ElevationSamples mode="dark" entry={entry} colours={colours} usage={usage} />}
      </div>
      <div className="elevation-checks"><h3>Checks</h3>
        <span className="sr-only" role="status">{state}</span>
        {checks.length ? <ul>{checks.map(check => <ComplianceRow key={check.label} size="compact"
          check={check.label} result={check.result} value={check.value} />)}</ul>
          : <p className="elevation-note">{elevationPath(entry.id)} is an effect outside the ordered scale.</p>}
      </div>
    </> : <p className="elevation-note">Select a level or effect to preview its shadow.</p>}
  </PalettePanel>
}

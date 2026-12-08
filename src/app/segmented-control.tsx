import { useId, useState, type CSSProperties, type HTMLAttributes } from 'react'
import type { SegmentedPresentation } from '../domain/composition.ts'
import { componentStateHas } from '../domain/component-states.ts'
import './segmented-control.css'

export function SegmentedControl<Value extends string>({ label, options, value, onChange, trackStyle, showLabel = true, previewState }: {
  label: string
  options: readonly { label: string; value: Value; style?: CSSProperties }[]
  value: Value
  onChange: (value: Value) => void
  trackStyle?: CSSProperties
  showLabel?: boolean
  previewState?: string
}) {
  const id = useId()
  return <div className="segmented-control" role="radiogroup" aria-label={showLabel ? undefined : label}
    aria-labelledby={showLabel ? id + '-label' : undefined}>
    {showLabel && <span className="segmented-control-label" id={id + '-label'}>{label}</span>}
    <div className="segmented-control-track" style={trackStyle}>
      {options.map(option => <label key={option.value} className="segmented-control-option" data-preview-state={previewState}>
        <input className="sr-only" type="radio" name={id} value={option.value}
          checked={option.value === value} onChange={() => onChange(option.value)} />
        <span style={option.style}>{option.label}</span>
      </label>)}
    </div>
  </div>
}

export function SegmentedPatternPreview({ presentation, interactive }: { presentation: SegmentedPresentation; interactive: boolean }) {
  const [value, setValue] = useState('0')
  if (!interactive) return <div className="segmented-control-track" style={presentation.track}>
    {presentation.options.map(option => <span className="segmented-control-option" key={option.value} data-selected={option.value === value}>
      <span style={option.style}>{option.label}</span>
    </span>)}
  </div>
  return <SegmentedControl label={presentation.label} options={presentation.options} value={value} onChange={setValue}
    trackStyle={presentation.track} showLabel={false} />
}

export function SegmentSpecimen({ label, style, interactive, selected, state, interaction }: {
  label: string; style: CSSProperties; interactive: boolean; selected: boolean; state: string; interaction?: HTMLAttributes<HTMLElement> | undefined
}) {
  const [value, setValue] = useState(selected ? 'selected' : '')
  if (interactive && interaction) return <div role="radiogroup" aria-label="Segment preview">
    <button {...interaction} type="button" role="radio" className="segmented-control-option segment-specimen-button"
      aria-checked={selected} aria-current={componentStateHas(state, 'current') || undefined} disabled={componentStateHas(state, 'disabled')}
      data-selected={selected} data-preview-state={state}><span style={style}>{label}</span></button>
  </div>
  return interactive ? <SegmentedControl label="Segment preview" options={[{ label, value: 'selected', style }]}
    value={value} onChange={setValue} showLabel={false} previewState={state} trackStyle={{ background: 'transparent', padding: 0 }} />
    : <span className="segmented-control-option" data-selected={selected} data-preview-state={state}><span style={style}>{label}</span></span>
}

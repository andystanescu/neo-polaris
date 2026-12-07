import { useId } from 'react'
import './segmented-control.css'

export function SegmentedControl<Value extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly { label: string; value: Value }[]
  value: Value
  onChange: (value: Value) => void
}) {
  const id = useId()
  return <div className="segmented-control" role="radiogroup" aria-labelledby={id + '-label'}>
    <span className="segmented-control-label" id={id + '-label'}>{label}</span>
    <div className="segmented-control-track">
      {options.map(option => <label key={option.value} className="segmented-control-option">
        <input className="sr-only" type="radio" name={id} value={option.value}
          checked={option.value === value} onChange={() => onChange(option.value)} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </div>
}

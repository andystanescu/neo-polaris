import { useEffect, useId, useRef, useState } from 'react'
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from 'react'
import { SelectControl, type SelectControlProps } from './select-control.tsx'
import './reused-components.css'

export { SelectControl } from './select-control.tsx'

type FieldProps = ComponentPropsWithRef<'input'> & {
  label: string
  error: string | undefined
  helper?: string
  accessory?: ReactNode
  leadingAccessory?: ReactNode
  hideLabel?: boolean
  fieldClassName?: string
  fieldRole?: 'search'
  fieldState?: string
  fieldStyle?: CSSProperties
  labelStyle?: CSSProperties
  descriptionStyle?: CSSProperties
}

export function TextInput({ label, error, helper, accessory, leadingAccessory, hideLabel, fieldClassName, fieldRole, fieldState,
  fieldStyle, labelStyle, descriptionStyle, id: suppliedId, ...input }: FieldProps) {
  const generatedId = useId()
  const id = suppliedId ?? generatedId
  const description = error ?? helper
  const field = <input {...input} id={id} aria-invalid={error ? true : undefined}
    aria-describedby={description ? id + '-description' : undefined} />

  return (
    <div className={fieldClassName ? `field ${fieldClassName}` : 'field'} data-disabled={input.disabled || undefined}
      role={fieldRole} data-state={fieldState} style={fieldStyle}>
      <label className={hideLabel ? 'sr-only' : undefined} htmlFor={id} style={labelStyle}>{label}</label>
      {accessory || leadingAccessory ? <div className="field-accessory">{leadingAccessory}{field}{accessory}</div> : field}
      {description && (
        <small className={error ? 'field-error' : 'field-helper'} id={id + '-description'} style={descriptionStyle}>
          {error && <span className="form-icon form-icon-alert" aria-hidden="true" />}{description}
        </small>
      )}
    </div>
  )
}

export function PasswordInput({ revealed, onReveal, showVisibilityToggle = true, ...input }: Omit<FieldProps, 'accessory' | 'type'> & {
  revealed: boolean
  onReveal: () => void
  showVisibilityToggle?: boolean
}) {
  const id = useId()
  return <TextInput {...input} id={input.id ?? id} type={revealed ? 'text' : 'password'} autoComplete={input.autoComplete ?? 'current-password'}
    accessory={showVisibilityToggle &&
      <button type="button" className="field-reveal" disabled={input.disabled}
        aria-label={revealed ? 'Hide password' : 'Show password'} aria-pressed={revealed} aria-controls={input.id ?? id}
        onMouseDown={event => {
          const sibling = event.currentTarget.previousElementSibling
          if (document.activeElement === sibling) event.preventDefault()
        }}
        onClick={event => {
          const field = event.currentTarget.previousElementSibling
          const selection = field instanceof HTMLInputElement ? [field.selectionStart, field.selectionEnd, field.selectionDirection] as const : undefined
          onReveal()
          if (field instanceof HTMLInputElement && selection?.[0] != null && selection[1] != null) {
            const [start, end, direction] = selection
            requestAnimationFrame(() => field.setSelectionRange(start, end, direction ?? undefined))
          }
        }}>
        <span className={revealed ? 'form-icon form-icon-eye-off' : 'form-icon form-icon-eye'} aria-hidden="true" />
      </button>
    } />
}

type SupplementalField = { label: string; helper?: string; error?: string }

export function SelectInput({ label, helper, error, ...props }: SelectControlProps & SupplementalField) {
  const fieldId = useId()
  const id = props.id ?? fieldId
  const description = error ?? helper
  const describedBy = [props['aria-describedby'], description ? id + '-detail' : undefined].filter(Boolean).join(' ') || undefined
  return <div className="field editor-field select-field">
    <label htmlFor={id} id={id + '-label'}>{label}</label>
    <SelectControl {...props} id={id} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={describedBy}
      aria-labelledby={props['aria-labelledby'] ?? (props['aria-label'] ? undefined : id + '-label')} />
    {description && <small className="select-help" data-error={Boolean(error) || undefined} id={id + '-detail'}>
      {error && <span className="select-icon" data-icon="alert" aria-hidden="true" />}{description}</small>}
  </div>
}

export function TextArea({ label, helper, error, fieldClassName, fieldState, fieldStyle, labelStyle, descriptionStyle, counter, growth, ...props }:
  ComponentPropsWithRef<'textarea'> & SupplementalField & Pick<FieldProps, 'fieldClassName' | 'fieldState' | 'fieldStyle' | 'labelStyle' | 'descriptionStyle'>
  & { counter?: string; growth?: string }) {
  const id = useId()
  const describedBy = [props['aria-describedby'], error || helper || counter ? id + '-detail' : undefined].filter(Boolean).join(' ') || undefined
  return <div className={fieldClassName ? 'field ' + fieldClassName : 'field editor-field'} style={fieldStyle}
    data-state={fieldState} data-growth={growth} data-disabled={props.disabled || undefined}>
    <label htmlFor={id} style={labelStyle}>{label}</label>
    <textarea {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} />
    {(error || helper || counter) && <small id={id + '-detail'} style={descriptionStyle}
      className={fieldClassName ? error ? 'field-error' : 'field-helper' : undefined}>
      {fieldClassName && error && <span className="form-icon form-icon-alert" aria-hidden="true" />}{error ?? helper}
      {counter && <span className="text-input-counter">{counter}</span>}
    </small>}
  </div>
}

const decimalPattern = '[+\\-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)'
const decimalNumber = new RegExp('^' + decimalPattern + '$')

type NumberFieldProps = Omit<FieldProps, 'type' | 'accessory' | 'leadingAccessory' | 'onChange' | 'value' | 'defaultValue' | 'ref'> & {
  unit?: string; value?: number | ''; defaultValue?: number | ''; onValueChange?: (value: number | undefined) => void
}

export function NumberInput({ unit, value, defaultValue = '', min, max, step, label, error, disabled, readOnly, onValueChange,
  onBlur, onFocus, onKeyDown, ...props }: NumberFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const [stored, setStored] = useState(String(defaultValue))
  const [editing, setEditing] = useState<string>()
  const text = editing ?? (value === undefined ? stored : String(value))
  const numeric = decimalNumber.test(text) && Number.isFinite(Number(text)) ? Number(text) : undefined
  const minimum = min === undefined ? -Infinity : Number(min)
  const maximum = max === undefined ? Infinity : Number(max)
  const increment = step && step !== 'any' && Number(step) > 0 ? Number(step) : 1
  const invalid = numeric === undefined ? Boolean(text) : numeric < minimum || numeric > maximum
  const rangeError = invalid && (numeric !== undefined ? 'Enter a value within the allowed range.' : editing === undefined ? 'Enter a number.' : undefined)
  const unitName = unit === 'px' ? 'pixels' : unit === '%' ? 'percent' : unit === '×' ? 'times' : unit
  useEffect(() => {
    input.current?.setCustomValidity(numeric !== undefined && invalid ? 'Enter a value within the allowed range.' : '')
  }, [numeric, invalid])
  const controlled = value !== undefined
  useEffect(() => {
    const form = input.current?.form
    if (!form || controlled) return
    function reset() { setStored(String(defaultValue)); setEditing(undefined) }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [controlled, defaultValue])

  function update(next: string) {
    setEditing(next)
    if (value === undefined) setStored(next)
    if (!next) onValueChange?.(undefined)
    else if (decimalNumber.test(next)) {
      const number = Number(next)
      if (Number.isFinite(number) && number >= minimum && number <= maximum) onValueChange?.(number)
    }
  }
  function adjust(direction: number, amount = 1) {
    const next = Number(((numeric ?? (typeof value === 'number' ? value : 0)) + direction * amount * increment).toPrecision(15))
    update(String(Math.min(maximum, Math.max(minimum, next))))
  }

  return <TextInput {...props} ref={input} label={label} type="text" role="spinbutton" inputMode="decimal" pattern={decimalPattern}
    value={text} disabled={disabled} readOnly={readOnly} error={error ?? (rangeError || undefined)}
    aria-valuemin={Number.isFinite(minimum) ? minimum : undefined} aria-valuemax={Number.isFinite(maximum) ? maximum : undefined}
    aria-valuenow={numeric} aria-valuetext={numeric !== undefined && unitName ? numeric + ' ' + unitName : undefined}
    onFocus={event => { setEditing(event.currentTarget.value); onFocus?.(event) }}
    onBlur={event => { setEditing(undefined); onBlur?.(event) }}
    onChange={event => update(event.currentTarget.value)}
    onKeyDown={event => {
      onKeyDown?.(event)
      if (event.defaultPrevented || disabled || readOnly) return
      const key = event.key
      if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(key)) return
      event.preventDefault()
      adjust(key === 'ArrowUp' || key === 'PageUp' ? 1 : -1, event.shiftKey || key.startsWith('Page') ? 10 : 1)
    }}
    accessory={<span className="number-input-controls">
      {unit && <span className="number-input-unit" aria-hidden="true">{unit}</span>}
      {([-1, 1] as const).map(direction => <button key={direction} type="button" tabIndex={-1}
        className="number-input-step" data-direction={direction < 0 ? 'down' : 'up'}
        aria-label={(direction < 0 ? 'Decrease ' : 'Increase ') + label.toLowerCase()}
        disabled={disabled || readOnly || (numeric !== undefined && (direction < 0 ? numeric <= minimum : numeric >= maximum))}
        onMouseDown={event => event.preventDefault()} onClick={event => { input.current?.focus(); adjust(direction, event.shiftKey ? 10 : 1) }}>
        <span aria-hidden="true" />
      </button>)}
    </span>} />
}

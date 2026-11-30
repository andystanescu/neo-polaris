import { useId } from 'react'
import type { ComponentPropsWithRef, ReactNode } from 'react'
import './reused-components.css'

type FieldProps = ComponentPropsWithRef<'input'> & {
  label: string
  error: string | undefined
  helper?: string
  accessory?: ReactNode
  leadingAccessory?: ReactNode
  hideLabel?: boolean
}

export function TextInput({ label, error, helper, accessory, leadingAccessory, hideLabel, ...input }: FieldProps) {
  const id = useId()
  const description = error ?? helper
  const field = <input {...input} id={id} aria-invalid={error ? true : undefined}
    aria-describedby={description ? id + '-description' : undefined} />

  return (
    <div className="field" data-disabled={input.disabled || undefined}>
      <label className={hideLabel ? 'sr-only' : undefined} htmlFor={id}>{label}</label>
      {accessory || leadingAccessory ? <div className="field-accessory">{leadingAccessory}{field}{accessory}</div> : field}
      {description && (
        <small className={error ? 'field-error' : 'field-helper'} id={id + '-description'}>
          {error && <span className="form-icon form-icon-alert" aria-hidden="true" />}{description}
        </small>
      )}
    </div>
  )
}

export function PasswordInput({ revealed, onReveal, ...input }: Omit<FieldProps, 'accessory' | 'type'> & {
  revealed: boolean
  onReveal: () => void
}) {
  return <TextInput {...input} type={revealed ? 'text' : 'password'} autoComplete="current-password"
    accessory={
      <button type="button" className="field-reveal" disabled={input.disabled}
        aria-label={revealed ? 'Hide password' : 'Show password'}
        onMouseDown={event => {
          const sibling = event.currentTarget.previousElementSibling
          if (document.activeElement === sibling) event.preventDefault()
        }}
        onClick={onReveal}>
        <span className={revealed ? 'form-icon form-icon-eye-off' : 'form-icon form-icon-eye'} aria-hidden="true" />
      </button>
    } />
}

type SupplementalField = { label: string; helper?: string; error?: string }

export function NativeSelect(props: ComponentPropsWithRef<'select'>) {
  return <span className="select-control">
    <select {...props} />
    <span className="select-chevron" aria-hidden="true" />
  </span>
}

export function SelectInput({ label, helper, error, ...props }: ComponentPropsWithRef<'select'> & SupplementalField) {
  const id = useId()
  return <div className="field editor-field">
    <label htmlFor={id}>{label}</label>
    <NativeSelect {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={error || helper ? id + '-detail' : undefined} />
    {(error || helper) && <small id={id + '-detail'}>{error ?? helper}</small>}
  </div>
}

export function TextArea({ label, helper, error, ...props }: ComponentPropsWithRef<'textarea'> & SupplementalField) {
  const id = useId()
  return <div className="field editor-field">
    <label htmlFor={id}>{label}</label>
    <textarea {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={error || helper ? id + '-detail' : undefined} />
    {(error || helper) && <small id={id + '-detail'}>{error ?? helper}</small>}
  </div>
}

export function NumberInput({ unit, ...props }: Omit<FieldProps, 'type' | 'accessory'> & { unit?: string }) {
  return <TextInput {...props} type="number" {...(unit ? { accessory: <span className="editor-unit" aria-hidden="true">{unit}</span> } : {})} />
}

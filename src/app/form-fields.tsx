import { useId } from 'react'
import type { ComponentPropsWithRef, ReactNode } from 'react'

type FieldProps = ComponentPropsWithRef<'input'> & {
  label: string
  error: string | undefined
  helper?: string
  accessory?: ReactNode
}

export function TextInput({ label, error, helper, accessory, ...input }: FieldProps) {
  const id = useId()
  const description = error ?? helper
  const field = <input {...input} id={id} aria-invalid={error ? true : undefined}
    aria-describedby={description ? id + '-description' : undefined} />

  return (
    <div className="field" data-disabled={input.disabled || undefined}>
      <label htmlFor={id}>{label}</label>
      {accessory ? <div className="field-accessory">{field}{accessory}</div> : field}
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

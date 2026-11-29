import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import './radio-button.css'

export function RadioButtonGroup({ legend, children, helper, size = 'm' }: {
  legend: string
  children: ReactNode
  helper?: string
  size?: 's' | 'm' | 'l'
}) {
  const helperId = useId()
  return <fieldset className="radio-button-group" data-size={size} aria-describedby={helper ? helperId : undefined}>
    <legend>{legend}</legend>
    <div className="radio-button-options">{children}</div>
    {helper && <p id={helperId} className="radio-button-helper">{helper}</p>}
  </fieldset>
}

export function RadioButton({ label, icon, iconOnly, ...input }: Omit<ComponentPropsWithRef<'input'>, 'type' | 'size'> & {
  label: string
  icon?: string
  iconOnly?: boolean
}) {
  return <label className="radio-button" data-icon-only={iconOnly}>
    <input {...input} className="sr-only" type="radio" aria-label={iconOnly ? label : undefined} />
    <span className="radio-button-face">
      {icon && <img src={icon} alt="" />}
      {!iconOnly && label}
    </span>
  </label>
}

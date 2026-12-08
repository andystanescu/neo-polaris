import { useEffect, useRef, useState, type HTMLAttributes } from 'react'
import { shortcutHint, type TextInputPresentation } from '../domain/text-input-design.ts'
import { componentStateHas } from '../domain/component-states.ts'
import { PasswordInput, TextArea, TextInput } from './form-fields.tsx'
import './text-input-design.css'

export function TextInputPreview({ design, interactive, state = design.state, interaction, onInputValue, onRevealChange }: {
  design: TextInputPresentation; interactive: boolean; state?: string; interaction?: HTMLAttributes<HTMLElement> | undefined
  onInputValue?: ((filled: boolean, valid: boolean) => void) | undefined
  onRevealChange?: ((revealed: boolean) => void) | undefined
}) {
  const { behaviour } = design
  const has = (feature: string) => componentStateHas(state, feature)
  const invalid = has('invalid') || has('error')
  const disabled = has('disabled')
  const readOnly = behaviour.readOnly || has('read-only')
  const passwordDefault = !has('masked') && (!behaviour.startMasked || (behaviour.showVisibilityToggle && has('revealed')))
  const [visibility, setVisibility] = useState<{ initial: boolean; revealed: boolean }>()
  const revealed = behaviour.showVisibilityToggle && visibility?.initial === passwordDefault ? visibility.revealed : passwordDefault
  const [mac, setMac] = useState(false)
  useEffect(() => { if (design.search) setMac(/Mac|iPhone|iPad/.test(navigator.platform)) }, [design.search])
  const filled = !has('empty') && ['filled', 'focus', 'revealed', 'error'].some(has)
  const example = design.password ? 'north-star-2026' : design.example
  const sample = filled ? example : ''
  const [value, setValue] = useState(sample)
  const input = useRef<HTMLInputElement>(null)
  const className = 'polaris-text-input' + (design.search ? ' polaris-search-input' : design.multiline ? ' polaris-textarea' : '')
  const searchIcon = design.search && <span className="form-icon form-icon-search" aria-hidden="true" />
  const chord = mac ? behaviour.shortcut?.mac : behaviour.shortcut?.other
  const shortcut = chord && <kbd className="search-input-shortcut" aria-hidden="true">{shortcutHint(chord, mac)}</kbd>
  const clearIcon = <span className="form-icon form-icon-search-clear" aria-hidden="true" />
  const updateValue = (next: string, valid: boolean) => { setValue(next); onInputValue?.(Boolean(next), valid) }
  const clear = () => { updateValue('', !behaviour.required); input.current?.focus() }
  if (!interactive) return <span className={'field ' + className + ' polaris-text-input-static'} style={design.style}
    data-state={state} data-disabled={disabled || undefined} data-invalid={invalid || undefined}>
    {!design.search && <span style={design.labelStyle}>{design.label}</span>}
    <span className="field-accessory" style={design.valueStyle}>
      {searchIcon}
      <span className={!sample ? 'polaris-text-input-placeholder' : undefined}>
        {sample ? design.password && !passwordDefault ? '••••••••••••' : sample : design.placeholder}
      </span>
      {design.search && (filled && behaviour.showClear && !readOnly ? <span className="search-input-clear">{clearIcon}</span> : !filled && shortcut)}
      {design.password && behaviour.showVisibilityToggle && <span className="field-reveal" aria-hidden="true">
        <span className={`form-icon form-icon-${passwordDefault ? 'eye-off' : 'eye'}`} /></span>}
    </span>
    {(design.helper || invalid || (design.multiline && design.showCounter)) && <small className={invalid ? 'field-error' : 'field-helper'} style={design.helperStyle}>
      {invalid && <span className="form-icon form-icon-alert" aria-hidden="true" />}{invalid ? design.error : design.helper}
      {design.multiline && design.showCounter && <span className="text-input-counter">{sample.length}{design.maxLength ? ' / ' + design.maxLength : ''}</span>}
    </small>}
  </span>
  const props = { ...interaction, fieldClassName: className,
    fieldState: state, fieldStyle: design.style, labelStyle: design.labelStyle, style: design.valueStyle,
    descriptionStyle: design.helperStyle, label: design.label, placeholder: design.placeholder,
    error: invalid ? design.error : undefined, helper: design.helper, disabled,
    value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => updateValue(event.currentTarget.value, event.currentTarget.validity.valid),
    autoComplete: behaviour.autoComplete, inputMode: behaviour.inputMode,
    required: behaviour.required, readOnly, maxLength: design.maxLength, 'aria-busy': has('validating') || undefined,
  }
  if (design.multiline) {
    const { error, onChange: _inputChange, ...textarea } = props
    const fieldStyle: Record<string, string | number> = {
      ...design.style, '--text-input-min-rows': behaviour.minRows, '--text-input-max-rows': behaviour.maxRows,
    }
    return <TextArea {...textarea} {...(error ? { error } : {})} growth={behaviour.growth}
      fieldStyle={fieldStyle}
      {...(design.showCounter ? { counter: design.maxLength ? value.length + ' / ' + design.maxLength : String(value.length) } : {})}
      onChange={event => updateValue(event.currentTarget.value, event.currentTarget.validity.valid)} />
  }
  if (design.search) return <TextInput {...props} type="search" ref={input} hideLabel fieldRole="search"
    fieldState={state === 'default' && value ? 'filled' : state}
    leadingAccessory={searchIcon} aria-keyshortcuts={chord}
    onKeyDown={event => {
      interaction?.onKeyDown?.(event)
      if (event.key === 'Escape' && value && !readOnly) {
        event.preventDefault()
        event.stopPropagation()
        clear()
      }
    }}
    accessory={value && behaviour.showClear && !readOnly ? <button type="button" className="search-input-clear" aria-label="Clear search"
      disabled={props.disabled} onClick={clear}>{clearIcon}</button> : !value && shortcut} />
  const field = design.password ? <PasswordInput {...props} revealed={revealed} showVisibilityToggle={behaviour.showVisibilityToggle}
    onReveal={() => { setVisibility({ initial: passwordDefault, revealed: !revealed }); onRevealChange?.(!revealed) }} />
    : <TextInput {...props} type="text" pattern={design.pattern} />
  return field
}

export type TextInputExportAssets = { css: string; eye: string; eyeOff: string; alert: string; search: string; clear: string }

export function textInputReactRuntime(assets?: TextInputExportAssets): string {
  const data = (svg: string) => 'data:image/svg+xml,' + encodeURIComponent(svg).replaceAll("'", '%27')
  const css = assets?.css.split('.polaris-text-input-static')[0]?.replace('./assets/eye.svg', data(assets.eye))
    .replace('./assets/icon-eye-off.svg', data(assets.eyeOff))
    .replace('./assets/icon-alert-triangle.svg', data(assets.alert))
    .replace('./assets/icon-search.svg', data(assets.search))
    .replace('./assets/icon-x.svg', data(assets.clear)) ?? ''
  return `const inputCss = ${JSON.stringify(css)}

type InputDesign = {
  password: boolean; search: boolean; label: string; placeholder: string; error: string; helper: string; state: string
  multiline: boolean; showCounter: boolean; maxLength?: number; pattern?: string
  behaviour: { required: boolean; readOnly: boolean; startMasked: boolean; showVisibilityToggle: boolean; showClear: boolean;
    minRows: number; maxRows: number; growth: 'fixed' | 'resize' | 'auto'; autoComplete: string;
    inputMode: InputHTMLAttributes<HTMLInputElement>['inputMode']; shortcut?: { mac: string; other: string } }
  style: CSSProperties & Record<\`--text-input-\${string}\`, string | number>
  labelStyle: CSSProperties; valueStyle: CSSProperties; helperStyle: CSSProperties
}

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'style' | 'size' | 'onChange' | 'onKeyDown'> & {
  label?: string; helper?: string; error?: string
  onChange?: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  state?: 'Default' | 'Hover' | 'Focus' | 'Filled' | 'Revealed' | 'Error' | 'Disabled'
}

function InputDesignField({ design, options = {} }: { design: InputDesign; options?: TextInputProps | undefined }) {
  const generatedId = useId()
  const { behaviour } = design
  const { id = generatedId, label = design.label, placeholder = design.placeholder, state: preset,
    disabled: disabledProp, helper = design.helper, error: suppliedError, autoComplete = behaviour.autoComplete || undefined,
    required = behaviour.required, readOnly: readOnlyProp, inputMode = behaviour.inputMode,
    value, defaultValue, onChange, onKeyDown, maxLength = design.maxLength, ...input } = options
  const state = preset?.toLowerCase() ?? design.state
  const has = (feature: string) => state.split(/\\s*\\+\\s*/).includes(feature)
  const disabled = disabledProp ?? has('disabled')
  const readOnly = readOnlyProp ?? (behaviour.readOnly || has('read-only'))
  const error = suppliedError ?? (has('error') || has('invalid') ? design.error : undefined)
  const description = error || helper
  const descriptionId = id + '-description'
  const [revealed, setRevealed] = useState(!has('masked') && (!behaviour.startMasked || (behaviour.showVisibilityToggle && has('revealed'))))
  const fieldRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [query, setQuery] = useState(String(defaultValue ?? ''))
  const filled = String(value ?? query).length > 0
  const [mac, setMac] = useState(false)
  useEffect(() => { if (design.search) setMac(/Mac|iPhone|iPad/.test(navigator.platform)) }, [design.search])
  const chord = mac ? behaviour.shortcut?.mac : behaviour.shortcut?.other
  const hint = chord && (mac ? chord.replaceAll('Control+', '⌃').replaceAll('Alt+', '⌥').replaceAll('Shift+', '⇧').replaceAll('Meta+', '⌘')
    : chord.replaceAll('Control', 'Ctrl').replaceAll('Meta', 'Win').replaceAll('+', ' '))
  useEffect(() => {
    if ((!design.search && !design.multiline) || disabled) return
    const focusSearch = (event: globalThis.KeyboardEvent) => {
      const pressed = [event.ctrlKey && 'Control', event.altKey && 'Alt', event.shiftKey && 'Shift', event.metaKey && 'Meta',
        event.key.toUpperCase()].filter(Boolean).join('+')
      if (event.defaultPrevented || !chord || pressed !== chord) return
      const field = fieldRef.current
      if (!field?.getClientRects().length) return
      event.preventDefault()
      field.focus()
    }
    const form = (fieldRef.current ?? textareaRef.current)?.form
    const reset = () => setQuery(String(defaultValue ?? ''))
    if (design.search && chord) document.addEventListener('keydown', focusSearch)
    form?.addEventListener('reset', reset)
    return () => {
      if (design.search) document.removeEventListener('keydown', focusSearch)
      form?.removeEventListener('reset', reset)
    }
  }, [design.search, design.multiline, disabled, defaultValue, chord])
  const clearSearch = () => {
    const field = fieldRef.current
    if (!field || disabled || readOnly) return
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setValue?.call(field, '')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.focus()
  }
  const field = createElement('input', { pattern: design.pattern, ...input, id, placeholder, disabled, ref: fieldRef, value, defaultValue, maxLength, required, readOnly, inputMode,
    type: design.search ? 'search' : design.password && !revealed ? 'password' : 'text', style: design.valueStyle,
    'aria-label': input['aria-label'] ?? (design.search && !input['aria-labelledby'] ? label : undefined),
    'aria-keyshortcuts': design.search ? chord : input['aria-keyshortcuts'],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      if (design.search) setQuery(event.currentTarget.value)
      onChange?.(event)
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event)
      if (design.search && filled && !readOnly && event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        event.stopPropagation()
        clearSearch()
      }
    },
    autoComplete,
    'aria-invalid': error ? true : input['aria-invalid'],
    'aria-describedby': [input['aria-describedby'], description ? descriptionId : undefined].filter(Boolean).join(' ') || undefined })
  const reveal = design.password && behaviour.showVisibilityToggle && createElement('button', { type: 'button', className: 'field-reveal', disabled,
    'aria-label': revealed ? 'Hide password' : 'Show password', 'aria-pressed': revealed, 'aria-controls': id,
    onMouseDown: (event: MouseEvent<HTMLButtonElement>) => {
      if (document.activeElement === event.currentTarget.previousElementSibling) event.preventDefault()
    },
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      const field = event.currentTarget.previousElementSibling
      const selection = field instanceof HTMLInputElement ? [field.selectionStart, field.selectionEnd, field.selectionDirection] as const : undefined
      setRevealed(current => !current)
      if (field instanceof HTMLInputElement && selection?.[0] != null && selection[1] != null) {
        const [start, end, direction] = selection
        requestAnimationFrame(() => field.setSelectionRange(start, end, direction ?? undefined))
      }
    },
  }, createElement('span', { className: 'form-icon ' + (revealed ? 'form-icon-eye-off' : 'form-icon-eye'), 'aria-hidden': true }))
  const searchAccessories = design.search && createElement('div', { className: 'field-accessory' },
    createElement('span', { className: 'form-icon form-icon-search', 'aria-hidden': true }), field,
    filled && !disabled && !readOnly && behaviour.showClear ? createElement('button', { type: 'button', className: 'search-input-clear', 'aria-label': 'Clear search', onClick: clearSearch },
      createElement('span', { className: 'form-icon form-icon-search-clear', 'aria-hidden': true }))
      : !filled && hint && createElement('kbd', { className: 'search-input-shortcut', 'aria-hidden': true }, hint))
  const count = design.multiline && design.showCounter ? String(value ?? query).length : undefined
  const textarea = design.multiline && createElement('textarea', { ...(input as TextareaHTMLAttributes<HTMLTextAreaElement>),
    id, placeholder, disabled, value, defaultValue, autoComplete, maxLength, required, readOnly, inputMode, ref: textareaRef, style: design.valueStyle,
    ...(description || count !== undefined ? { 'aria-describedby': [input['aria-describedby'], descriptionId].filter(Boolean).join(' ') } : {}),
    'aria-invalid': error ? true : input['aria-invalid'],
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => { setQuery(event.currentTarget.value); onChange?.(event) }, onKeyDown,
  })
  return createElement('div', { className: 'field polaris-text-input' + (design.search ? ' polaris-search-input' : design.multiline ? ' polaris-textarea' : ''),
    role: design.search ? 'search' : undefined,
    style: design.multiline ? { ...design.style, '--text-input-min-rows': behaviour.minRows, '--text-input-max-rows': behaviour.maxRows } : design.style,
    'data-growth': design.multiline ? behaviour.growth : undefined,
    'data-state': !disabled && has('disabled') ? undefined : state, 'data-disabled': disabled || undefined },
    !design.search && createElement('label', { htmlFor: id, style: design.labelStyle }, label),
    textarea || searchAccessories || (reveal ? createElement('div', { className: 'field-accessory' }, field, reveal) : field),
    (description || count !== undefined) && createElement('small', { id: descriptionId, className: error ? 'field-error' : 'field-helper', style: design.helperStyle },
      error && createElement('span', { className: 'form-icon form-icon-alert', 'aria-hidden': true }), description,
      count !== undefined && createElement('span', { className: 'text-input-counter' }, count + (maxLength ? ' / ' + maxLength : ''))))
}`
}

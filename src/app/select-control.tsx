import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ComponentPropsWithRef, CSSProperties, KeyboardEvent, ReactNode } from 'react'
import spinner from './assets/version-picker-spinner.svg'
import './select-control.css'

type OptionState = { kind: 'loading' } | { kind: 'error'; retry?: () => void }
export type SelectControlProps = Omit<ComponentPropsWithRef<'select'>, 'placeholder'> & {
  placeholder?: string
  density?: 'medium' | 'small'
  leadingIcon?: string
  loading?: boolean
  optionState?: OptionState
  emptyAction?: { href: string; label: string }
}

type Option = { value: string; label: string; description?: string; disabled: boolean; index: number }
type Group = { label?: string; options: Option[] }
type OptionProps = { value?: string | number; label?: string; disabled?: boolean; children?: ReactNode; 'data-description'?: string }

function optionText(children: ReactNode): string {
  return Children.toArray(children).map(child => typeof child === 'string' || typeof child === 'number' ? String(child) : '').join('')
}

function readGroups(children: ReactNode) {
  const groups: Group[] = []
  let index = 0
  function read(nodes: ReactNode, group?: Group, disabled = false) {
    Children.forEach(nodes, node => {
      if (!isValidElement<OptionProps>(node)) return
      if (node.type === Fragment) read(node.props.children, group, disabled)
      if (node.type === 'optgroup') {
        const next = { label: node.props.label ?? '', options: [] }
        groups.push(next)
        read(node.props.children, next, disabled || node.props.disabled)
      }
      if (node.type === 'option') {
        const text = optionText(node.props.children)
        const target = group ?? (groups.at(-1)?.label === undefined ? groups.at(-1) : undefined) ?? { options: [] }
        if (!groups.includes(target)) groups.push(target)
        const description = node.props['data-description']
        target.options.push({ value: String(node.props.value ?? text), label: node.props.label ?? text,
          disabled: disabled || Boolean(node.props.disabled), index: index++, ...(description ? { description } : {}) })
      }
    })
  }
  read(children)
  return groups
}

const nativeQuery = '(width < 680px), (pointer: coarse)'
function preferNative() {
  return window.matchMedia(nativeQuery).matches || typeof HTMLElement.prototype.showPopover !== 'function'
}
function observeNative(notify: () => void) {
  const query = window.matchMedia(nativeQuery)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

export function SelectControl({ children, placeholder, density = 'medium', leadingIcon, loading = false, optionState, emptyAction,
  value, defaultValue, ref, onChange, onFocus, ...props }: SelectControlProps) {
  const simpleDevice = useSyncExternalStore(observeNative, preferNative, () => true)
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState<number>()
  const [nativeValue, setNativeValue] = useState<string>()
  const trigger = useRef<HTMLButtonElement>(null)
  const select = useRef<HTMLSelectElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const typeahead = useRef({ text: '', at: 0 })
  const groups = readGroups(children)
  const options = groups.flatMap(group => group.options)
  const hasEmptyOption = options.some(option => option.value === '')
  const needsPlaceholder = placeholder !== undefined && !hasEmptyOption
  const hasSearch = options.filter(option => !option.disabled).length > 10
  const custom = !simpleDevice && !props.multiple && !props.required && (props.size ?? 1) <= 1
  const selectedValue = value ?? nativeValue ?? defaultValue ?? options.find(option => !option.disabled)?.value
  const selected = options.find(option => option.value === String(selectedValue))
  const emptyValue = !selected || (selected.disabled && selected.value === '')
  const selectedText = selected?.label ?? placeholder ?? 'Choose an option'
  const term = query.trim().toLowerCase()
  const shownGroups = groups.map(group => ({ ...group, options: group.options.filter(option =>
    !(option.disabled && option.value === '') && [option.label, option.description, group.label].join(' ').toLowerCase().includes(term)) }))
  const visibleOptions = shownGroups.flatMap(group => group.options)
  const navigable = visibleOptions.filter(option => !option.disabled)
  const optionId = (index: number) => id + '-option-' + index
  const disabled = props.disabled || loading

  useLayoutEffect(() => {
    // The native field owns the value of uncontrolled selects, including named form fields.
    if (custom && value === undefined && select.current) setNativeValue(select.current.value)
  })

  useEffect(() => {
    if (!custom || value !== undefined) return
    const field = select.current
    const form = field?.form
    if (!field || !form) return
    let frame = 0
    function readAfterReset() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setNativeValue(field!.value))
    }
    form.addEventListener('reset', readAfterReset)
    return () => {
      form.removeEventListener('reset', readAfterReset)
      cancelAnimationFrame(frame)
    }
  }, [custom, value, props.form])

  function close(restoreFocus = false) {
    if (popup.current?.matches(':popover-open')) popup.current.hidePopover()
    setOpen(false)
    if (restoreFocus) trigger.current?.focus()
  }

  function positionPopup() {
    const button = trigger.current
    const panel = popup.current
    if (!button || !panel) return
    const rect = button.getBoundingClientRect()
    const fieldBottom = button.closest('.select-field')?.getBoundingClientRect().bottom ?? rect.bottom
    const below = window.innerHeight - fieldBottom - 16
    const above = rect.top - 16
    const flip = below < 260 && above > below
    Object.assign(panel.style, { left: rect.left + 'px', width: rect.width + 'px',
      top: flip ? 'auto' : (fieldBottom + 8) + 'px', bottom: flip ? (window.innerHeight - rect.top + 8) + 'px' : 'auto',
      maxHeight: Math.max(0, flip ? above : below) + 'px' })
  }

  function show(keyboard = false, first?: 'first' | 'last') {
    if (!popup.current || disabled) return
    const enabled = options.filter(option => !option.disabled)
    const start = first === 'last' ? enabled.at(-1) : first === 'first' ? enabled[0] : selected?.disabled ? undefined : selected
    setQuery('')
    setActive(keyboard ? start?.index : undefined)
    typeahead.current = { text: '', at: 0 }
    positionPopup()
    popup.current.showPopover()
    setOpen(true)
    if (hasSearch && !optionState) searchInput.current?.focus()
  }

  useEffect(() => {
    if (!open || !custom) return
    function reposition(event: Event) {
      if (event.target instanceof Node && popup.current?.contains(event.target)) return
      positionPopup()
    }
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [open, custom])

  useEffect(() => {
    if (!custom || disabled) close()
  }, [custom, disabled])

  useEffect(() => {
    if (open && active !== undefined) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' })
  }, [open, active, id])

  function choose(option: Option) {
    if (option.disabled || !select.current) return
    close(true)
    if (option.value === selected?.value) return
    select.current.value = option.value
    select.current.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function navigate(event: KeyboardEvent, searching: boolean) {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(true); return }
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        show(true, event.key === 'ArrowUp' ? 'last' : 'first')
      }
      return
    }
    const index = navigable.findIndex(option => option.index === active)
    if (event.key === 'Enter' || (!searching && event.key === ' ')) {
      if (navigable[index]) { event.preventDefault(); choose(navigable[index]) }
      else if (searching) event.preventDefault()
      return
    }
    if (['ArrowDown', 'ArrowUp'].includes(event.key) || (!searching && ['Home', 'End'].includes(event.key))) {
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' || (event.key === 'ArrowUp' && index === -1) ? navigable.length - 1
        : event.key === 'ArrowUp' ? Math.max(0, index - 1) : Math.min(navigable.length - 1, index + 1)
      setActive(navigable[next]?.index)
      return
    }
    if (!searching && event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const at = Date.now()
      const key = event.key.toLowerCase()
      const text = at - typeahead.current.at < 700 ? typeahead.current.text + key : key
      typeahead.current = { text, at }
      const ordered = [...navigable.slice(index + 1), ...navigable.slice(0, index + 1)]
      const match = ordered.find(option => option.label.toLowerCase().startsWith(text))
      if (match) { event.preventDefault(); setActive(match.index) }
    }
  }

  const activeId = open && active !== undefined && navigable.some(option => option.index === active) ? optionId(active) : undefined
  const iconStyle = leadingIcon ? { '--select-leading-icon': `url("${leadingIcon}")` } as CSSProperties : undefined
  const icon = leadingIcon && <span className="select-leading-icon" aria-hidden="true" />
  const chevron = <span className="select-chevron" aria-hidden="true">{loading && <img src={spinner} width={16} height={16} alt="" />}</span>
  const menuId = id + '-list'
  return <div className="select-control" data-density={density} data-custom={custom || undefined} data-leading={Boolean(leadingIcon) || undefined}
    data-loading={loading || undefined} style={iconStyle} onBlur={event => {
      if (open && !event.currentTarget.contains(event.relatedTarget)) close()
    }}>
    <select {...props} value={value} defaultValue={defaultValue} disabled={disabled} aria-busy={loading || props['aria-busy']}
      className={['select-native', props.className].filter(Boolean).join(' ')}
      {...(custom ? { id: undefined, 'aria-hidden': true, tabIndex: -1 } : {})}
      ref={element => {
        select.current = element
        if (typeof ref === 'function') return ref(element)
        if (ref) ref.current = element
      }} onChange={event => {
        if (custom && value === undefined) setNativeValue(event.currentTarget.value)
        onChange?.(event)
      }} onFocus={event => { onFocus?.(event); if (custom) trigger.current?.focus() }}>
      {needsPlaceholder && <option value="" disabled>{placeholder}</option>}{children}
    </select>
    {custom ? <>
      <button type="button" role="combobox" className={['select-trigger', props.className].filter(Boolean).join(' ')} id={props.id}
        title={props.title} tabIndex={props.tabIndex}
        ref={trigger} aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']} aria-describedby={props['aria-describedby']}
        aria-invalid={props['aria-invalid']} aria-expanded={open} aria-controls={menuId} aria-haspopup="listbox" aria-busy={loading || undefined}
        aria-activedescendant={hasSearch ? undefined : activeId} disabled={disabled} data-placeholder={emptyValue || undefined}
        onClick={() => open ? close() : show()} onKeyDown={event => navigate(event, false)}>
        {icon}<span className="select-value">{selectedText}</span>{chevron}
      </button>
      <div className="select-popup" popover="auto" ref={popup} onToggle={event => {
        if (!event.currentTarget.matches(':popover-open')) setOpen(false)
      }} onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); event.stopPropagation(); close(true) }
      }}>
        {hasSearch && !optionState && <div className="select-search">
          <span className="select-icon" data-icon="search" aria-hidden="true" />
          <input ref={searchInput} type="text" role="combobox" aria-label="Find an option" aria-autocomplete="list" aria-expanded={open}
            aria-controls={menuId} aria-activedescendant={activeId} placeholder="Find an option" value={query}
            onChange={event => { setQuery(event.currentTarget.value); setActive(undefined) }} onKeyDown={event => navigate(event, true)} />
          {query && <button type="button" className="select-clear" aria-label="Clear search" onClick={() => {
            setQuery(''); setActive(undefined); searchInput.current?.focus()
          }}><span className="select-icon" data-icon="clear" aria-hidden="true" /></button>}
        </div>}
        <div id={menuId} className="select-options" role="listbox" aria-label={props['aria-label'] ?? 'Options'}
          aria-labelledby={props['aria-labelledby']} aria-busy={optionState?.kind === 'loading' || undefined}>
          {open && !optionState && shownGroups.map((group, groupIndex) => {
            if (!group.options.length) return null
            const rows = group.options.map(option => <div key={option.index} id={optionId(option.index)} role="option" className="select-option"
              aria-selected={selected?.index === option.index} aria-disabled={option.disabled || undefined} data-active={activeId === optionId(option.index) || undefined}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
              <span className="select-option-text"><span>{option.label}</span>{option.description && <small>{option.description}</small>}</span>
              {option.disabled ? <span className="select-icon" data-icon="lock" aria-hidden="true" /> : selected?.index === option.index &&
                <span className="select-icon" data-icon="check" aria-hidden="true" />}
            </div>)
            if (group.label === undefined) return <Fragment key={groupIndex}>{rows}</Fragment>
            const groupId = id + '-group-' + groupIndex
            return <div key={groupIndex} className="select-option-group" role="group" aria-labelledby={groupId}>
              <div id={groupId} className="select-group-label">{group.label}</div>{rows}</div>
          })}
        </div>
        {optionState?.kind === 'loading' ? <div className="select-message" role="status"><strong>
          <img className="select-spinner" src={spinner} width={16} height={16} alt="" />Loading options…</strong><p>This usually takes a second or two.</p></div>
          : optionState?.kind === 'error' ? <div className="select-message" role="status"><strong><span className="select-icon" data-icon="error" aria-hidden="true" />Options didn’t load</strong>
            <p>Try again. Your current choice is kept.</p>{optionState.retry && <button type="button" className="select-message-action" onClick={optionState.retry}>
              <span className="select-icon" data-icon="retry" aria-hidden="true" />Try again</button>}</div>
            : !visibleOptions.length && <div className="select-message" role="status"><strong><span className="select-icon" data-icon="info" aria-hidden="true" />
              {term ? `No options match “${query.trim()}”` : 'No options available'}</strong>
              {term ? <><p>Check the spelling or clear the search to see all options.</p>
                <button type="button" className="select-message-action" onClick={() => { setQuery(''); searchInput.current?.focus() }}>
                  <span className="select-icon" data-icon="clear-link" aria-hidden="true" />Clear search</button></>
                : emptyAction && <a className="select-message-action" href={emptyAction.href}>
                  <span className="select-icon" data-icon="forward" aria-hidden="true" />{emptyAction.label}</a>}
            </div>}
      </div>
    </> : <>{icon}{chevron}</>}
  </div>
}

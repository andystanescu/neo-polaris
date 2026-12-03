import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import spinner from './assets/version-picker-spinner.svg'
import { dropdownBounds, observeDropdownViewport, touchDropdownLayout } from './dropdown-viewport.ts'
import './version-picker.css'

export type VersionOption = { id: string; label: string; status: 'Latest' | 'Older' | 'Draft'; meta?: string; disabled?: boolean }

export function savedVersionOptions(versions: readonly { id: string; number: string; savedAt?: string; publishedAt?: string }[]): VersionOption[] {
  const sorted = [...versions].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') ||
    b.number.localeCompare(a.number, 'en', { numeric: true }))
  const latest = sorted.find(version => version.publishedAt)?.id
  return sorted.map(version => {
    const date = version.publishedAt ?? version.savedAt
    const status = version.publishedAt ? version.id === latest ? 'Latest' : 'Older' : 'Draft'
    const meta = date ? `${version.publishedAt ? 'Published' : 'Saved'} ${new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' })}`
      : version.publishedAt ? 'Published' : 'Saved version'
    return { id: version.id, label: 'v' + version.number, status, meta }
  })
}

function VersionBadge({ status }: { status: VersionOption['status'] | 'New' }) {
  return <span className="version-picker-badge" data-status={status}>{status}</span>
}

export function VersionPicker({ label, versions, selected, onChange, heading = 'Versions', historyHref, size = 'medium',
  showIcon = true, showStatus = true, disabled = false, loadState, currentVersion }: {
  label: string; versions: readonly VersionOption[]; selected: string; onChange: (id: string) => void
  heading?: string; historyHref?: string; size?: 'medium' | 'small'; showIcon?: boolean; showStatus?: boolean; disabled?: boolean
  loadState?: { kind: 'loading' } | { kind: 'error'; retry: () => void }; currentVersion?: VersionOption
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const initialFocus = useRef<'selected' | 'first' | 'last' | 'trigger'>('selected')
  const typeahead = useRef({ text: '', at: 0 })
  const id = useId()
  const current = versions.find(version => version.id === selected) ?? currentVersion ?? versions[0]
  const long = !loadState && versions.length > 8
  const term = query.trim().toLowerCase()
  const choices = versions.filter(version => [version.label, version.status, version.meta].join(' ').toLowerCase().includes(term))
    .sort((a, b) => Number(b.status === 'Draft') - Number(a.status === 'Draft'))
  const options = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not([aria-disabled="true"])') ?? [])]

  useLayoutEffect(() => {
    const button = trigger.current
    const panel = menu.current
    if (!open || !button || !panel) return
    const positionMenu = () => {
      const { left, top, bottom, width, maxHeight } = dropdownBounds(button, 338)
      panel.style.setProperty('--version-menu-left', left)
      panel.style.setProperty('--version-menu-top', top)
      panel.style.setProperty('--version-menu-bottom', bottom)
      panel.style.setProperty('--version-menu-width', width)
      panel.style.setProperty('--version-menu-height', maxHeight)
    }
    positionMenu()
    return observeDropdownViewport(panel, positionMenu)
  }, [open])

  useEffect(() => {
    if (!open) return
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not([aria-disabled="true"])') ?? [])]
    const start = initialFocus.current
    const focused = start === 'last' ? buttons.at(-1) : start === 'first' ? buttons[0]
      : search.current ?? buttons.find(button => button.getAttribute('aria-selected') === 'true') ?? buttons[0]
    const focusTarget = focused ?? list.current
    if (start === 'trigger') trigger.current?.focus({ preventScroll: true })
    else focusTarget?.focus()
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  function show(start: typeof initialFocus.current) {
    initialFocus.current = start
    typeahead.current = { text: '', at: 0 }
    setQuery('')
    setOpen(true)
  }
  function close() { setOpen(false); trigger.current?.focus() }
  function navigate(event: KeyboardEvent) {
    if (!open) return
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    if (search.current && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault(); event.stopPropagation(); search.current.focus(); return
    }
    const items = options()
    const index = items.indexOf(event.target as HTMLButtonElement)
    const inList = index >= 0 || event.target === list.current
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || (inList && ['Home', 'End'].includes(event.key))) {
      if (!inList && event.target !== search.current && event.target !== trigger.current) return
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' || (index < 0 && event.key === 'ArrowUp') ? items.length - 1
        : event.key === 'ArrowUp' ? Math.max(0, index - 1) : Math.min(items.length - 1, index + 1)
      items[next]?.focus()
    } else if (inList && event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const at = Date.now()
      const key = event.key.toLowerCase()
      const text = at - typeahead.current.at < 700 ? typeahead.current.text + key : key
      typeahead.current = { text, at }
      const ordered = [...items.slice(index + 1), ...items.slice(0, index + 1)]
      const match = ordered.find(item => item.dataset.version?.toLowerCase().startsWith(text))
      if (match) { event.preventDefault(); match.focus() }
    }
  }

  function rows(items: readonly VersionOption[]) {
    return items.map(version => <button key={version.id} className="version-picker-option" role="option" type="button" tabIndex={-1}
      aria-selected={selected === version.id} aria-disabled={version.disabled || undefined} data-version={version.label}
      onClick={() => {
        if (version.disabled) return
        close()
        if (selected !== version.id) onChange(version.id)
      }}>
      <span className="version-picker-option-text"><span className="version-picker-option-title"><strong>{version.label}</strong>
        <VersionBadge status={version.status} /></span>{version.meta && <small>{version.meta}</small>}</span>
      {version.disabled ? <span className="version-picker-icon" data-icon="lock" aria-hidden="true" /> : selected === version.id &&
        <span className="version-picker-icon" data-icon="check" aria-hidden="true" />}
    </button>)
  }

  const summary = <>
    {showIcon && <span className="version-picker-icon" data-icon="commit" aria-hidden="true" />}
    <strong>{current?.label ?? 'Not published yet'}</strong>
    {showStatus && <VersionBadge status={current?.status ?? 'New'} />}
  </>
  const drafts = choices.filter(version => version.status === 'Draft')
  const published = choices.filter(version => version.status !== 'Draft')
  return <div className="version-picker" data-size={size} ref={root} onKeyDown={navigate}
    onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    {size === 'small' && <span className="version-picker-label">{label}</span>}
    {current ? <button className="version-picker-trigger" type="button" ref={trigger} disabled={disabled}
      aria-label={`${label} ${current.label}, ${current.status}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={event => open ? close() : show(event.detail && window.matchMedia(touchDropdownLayout).matches ? 'trigger' : 'selected')} onKeyDown={event => {
        if (open || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
        event.preventDefault()
        show(event.key === 'ArrowDown' ? 'first' : 'last')
      }}>{summary}<span className="version-picker-icon" data-icon="chevron" aria-hidden="true" /></button>
      : <div className="version-picker-trigger" data-new="true">{summary}</div>}
    {open && current && <div className="version-picker-menu" ref={menu}>
      {long && <label className="version-picker-search"><span className="version-picker-icon" data-icon="search" aria-hidden="true" />
        <input ref={search} type="search" aria-label="Find a version" placeholder="Find a version" value={query} onChange={event => setQuery(event.target.value)} />
        <kbd aria-hidden="true">{navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K'}</kbd>
      </label>}
      {!long && <div className="version-picker-group" id={id + '-heading'}>{heading}</div>}
      <div className="version-picker-options" id={id} role="listbox" ref={list} tabIndex={-1}
        {...(long ? { 'aria-label': heading } : { 'aria-labelledby': id + '-heading' })}>
        {!loadState && (long ? <>
          {drafts.length > 0 && <div role="group" aria-label="Draft" className="version-picker-option-group">
            <div className="version-picker-group" aria-hidden="true">Draft</div>{rows(drafts)}</div>}
          {published.length > 0 && <div role="group" aria-label="Published" className="version-picker-option-group">
            <div className="version-picker-group" aria-hidden="true">Published · {published.length}</div>{rows(published)}</div>}
        </> : rows(choices))}
      </div>
      {loadState?.kind === 'loading' && <div className="version-picker-message" role="status">
        <img src={spinner} width={16} height={16} alt="" />Loading versions…</div>}
      {loadState?.kind === 'error' && <>
        <div className="version-picker-message" role="status"><span className="version-picker-icon" data-icon="alert" aria-hidden="true" />
          <div><strong>Versions didn’t load</strong><p>Check your connection, then try again. You are still viewing {current.label}.</p></div></div>
        <button type="button" className="version-picker-history" onClick={loadState.retry}>
          <span className="version-picker-icon" data-icon="retry" aria-hidden="true" />Try again</button>
      </>}
      {!loadState && !choices.length && <p className="version-picker-note" role="status">No matching versions.</p>}
      {!loadState && versions.length === 1 && current.status === 'Latest' && <p className="version-picker-note">This is the only published version. Earlier versions will show here after the next publish.</p>}
      {!loadState && historyHref && <a className="version-picker-history" href={historyHref} onClick={() => setOpen(false)}>
        <span className="version-picker-icon" data-icon="history" aria-hidden="true" />{long ? `View all ${versions.length} versions` : 'View full history'}</a>}
    </div>}
  </div>
}

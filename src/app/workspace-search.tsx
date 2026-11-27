import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { Project } from '../domain/project.ts'
import { findSearchEntries, indexWorkspace, parseSearch, searchGroups, suggestSearchEntries } from './search-index.ts'
import type { SearchEntry, SearchGroup } from './search-index.ts'
import search from './assets/icon-search.svg'
import history from './assets/icon-history.svg'
import close from './assets/icon-x.svg'
import component from './assets/icon-component.svg'
import layers from './assets/icon-layers.svg'
import palette from './assets/icon-palette.svg'
import './workspace-search.css'

type Row = { key: string; label: string; entry?: SearchEntry; group?: SearchGroup }
const icons: Record<SearchGroup, string> = {
  Components: component, Tokens: palette, Icons: palette, Patterns: layers, Layouts: layers,
}

function readRecent(key: string): string[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(items) ? items.filter((item): item is string => typeof item === 'string').slice(0, 4) : []
  } catch { return [] }
}

function SearchIcon({ src }: { src: string }) {
  return <span className="workspace-search-icon" aria-hidden="true" style={{ maskImage: `url("${src}")` }} />
}

function Highlight({ label, term }: { label: string; term: string }) {
  const index = term ? label.toLowerCase().indexOf(term.toLowerCase()) : -1
  if (index < 0) return label
  return <>{label.slice(0, index)}<mark>{label.slice(index, index + term.length)}</mark>{label.slice(index + term.length)}</>
}

export function WorkspaceSearch({ project, workspaceName, onOpen }: {
  project: Project; workspaceName: string; onOpen: (entry: SearchEntry) => void
}) {
  const recentKey = `polaris.search.recent.${workspaceName}`
  const [recent, setRecent] = useState(() => readRecent(recentKey))
  const [query, setQuery] = useState('')
  const [settled, setSettled] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<string>()
  const [showAll, setShowAll] = useState<SearchGroup | 'all'>()
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const shortcut = /Mac|iPhone|iPad/i.test(navigator.platform) ? '⌘K' : 'Ctrl K'
  const entries = useMemo(() => indexWorkspace(project), [project])
  const trimmed = query.trim()
  const searching = Boolean(trimmed)
  const waiting = searching && trimmed !== settled
  const results = useMemo(() => findSearchEntries(entries, settled), [entries, settled])
  const suggestions = useMemo(() => settled && !results.length ? suggestSearchEntries(entries, settled) : [], [entries, settled, results])
  const groups = searchGroups.flatMap(group => {
    if (showAll && showAll !== 'all' && showAll !== group) return []
    const matches = results.filter(entry => entry.group === group)
    if (!matches.length) return []
    const rows = (showAll ? matches : matches.slice(0, 3)).map((entry): Row => ({ key: entry.id, label: entry.label, entry }))
    const seeAll = !showAll && matches.length > rows.length ? { key: `all-${group}`, label: `See all ${matches.length}`, group } : undefined
    return [{ group, count: matches.length, rows, seeAll }]
  })
  const recents = recent.map((label, index): Row => ({ key: `recent-${index}`, label }))
  const rows = waiting ? [] : searching
    ? groups.flatMap(group => group.seeAll ? [...group.rows, group.seeAll] : group.rows)
    : recents
  const dropdown = open && !waiting && (searching || Boolean(recent.length))
  const activeRow = rows.find(row => row.key === active)

  function remember(next: string) {
    const history = next ? [next, ...recent.filter(item => item.toLowerCase() !== next.toLowerCase())].slice(0, 4) : []
    setRecent(history)
    try { localStorage.setItem(recentKey, JSON.stringify(history)) } catch { /* Keep history in this tab. */ }
  }

  function update(value: string) {
    setQuery(value)
    setActive(undefined)
    setShowAll(undefined)
    setOpen(true)
    if (!value.trim()) setSettled('')
  }

  function dismiss() {
    setOpen(false)
    setActive(undefined)
  }

  function select(row: Row) {
    if (row.entry) {
      remember(trimmed)
      dismiss()
      onOpen(row.entry)
    } else if (row.group) {
      remember(trimmed)
      setShowAll(row.group)
      setActive(undefined)
      input.current?.focus()
    } else {
      update(row.label)
      input.current?.focus()
    }
  }

  function submitAll() {
    if (!searching || waiting || !results.length) return
    remember(trimmed)
    setShowAll('all')
    setActive(undefined)
    input.current?.focus()
  }

  useEffect(() => {
    if (!trimmed) return
    const timer = window.setTimeout(() => setSettled(trimmed), 250)
    return () => window.clearTimeout(timer)
  }, [trimmed])

  useEffect(() => {
    function shortcutSearch(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('dialog[open]')) return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
      setOpen(true)
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) dismiss()
    }
    window.addEventListener('keydown', shortcutSearch)
    window.addEventListener('polaris:account-menu-open', dismiss)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', shortcutSearch)
      window.removeEventListener('polaris:account-menu-open', dismiss)
      document.removeEventListener('pointerdown', outside)
    }
  }, [])

  useEffect(() => {
    if (active) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, id])

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (query) update('')
      else { dismiss(); event.currentTarget.blur() }
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    setOpen(true)
    if (!rows.length) return
    const index = rows.findIndex(row => row.key === active)
    const next = event.key === 'ArrowDown' ? (index + 1) % rows.length
      : index <= 0 ? rows.length - 1 : index - 1
    setActive(rows[next]?.key)
  }

  function option(row: Row) {
    return <div key={row.key} id={`${id}-${row.key}`} role="option" aria-selected={active === row.key}
      className={`workspace-search-row${row.group ? ' workspace-search-see-all' : ''}`}
      onMouseDown={event => event.preventDefault()} onClick={() => select(row)}>
      {row.group ? row.label : <>
        {row.entry?.swatch
          ? <span className="workspace-search-swatch" style={{ backgroundColor: row.entry.swatch }} aria-hidden="true" />
          : <span className="workspace-search-tile"><SearchIcon src={row.entry ? icons[row.entry.group] : history} /></span>}
        <span className="workspace-search-label"><Highlight label={row.label} term={row.entry ? parseSearch(settled).term : ''} /></span>
        {row.entry && <small>{row.entry.detail}</small>}
        {active === row.key && <kbd aria-hidden="true">↵</kbd>}
      </>}
    </div>
  }

  return <div className="workspace-search" role="search" ref={root} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) dismiss()
  }}>
    <form className="workspace-search-field" onSubmit={event => {
      event.preventDefault()
      if (activeRow && dropdown) select(activeRow)
      else if (waiting) {
        setSettled(trimmed)
        setShowAll('all')
        remember(trimmed)
      }
      else submitAll()
    }}>
      <SearchIcon src={search} />
      <input ref={input} type="search" role="combobox" aria-label="Search workspace"
        aria-autocomplete="list" aria-expanded={dropdown} aria-controls={dropdown ? `${id}-results` : undefined}
        aria-activedescendant={dropdown && activeRow ? `${id}-${activeRow.key}` : undefined}
        aria-keyshortcuts="Control+K Meta+K" autoComplete="off"
        placeholder="Search components, tokens…" value={query} onChange={event => update(event.currentTarget.value)}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKeyDown} />
      {query
        ? <button type="button" className="workspace-search-clear" aria-label="Clear search" onClick={() => { update(''); input.current?.focus() }}><SearchIcon src={close} /></button>
        : <kbd className="workspace-search-shortcut" aria-hidden="true">{shortcut}</kbd>}
    </form>
    <span className="sr-only" role="status">{dropdown && searching && !waiting ? `${results.length} search results` : ''}</span>
    {dropdown && <div className="workspace-search-panel" onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); dismiss(); input.current?.focus() }
    }}>
      <div className="workspace-search-body">
        {!searching && <div className="workspace-search-group-header"><strong>Recent</strong>
          <button type="button" onClick={() => { remember(''); input.current?.focus() }}>Clear</button>
        </div>}
        <div id={`${id}-results`} role="listbox" aria-label={searching ? 'Search results' : 'Recent searches'} aria-busy={waiting}>
          {searching ? !waiting && groups.map(({ group, count, rows, seeAll }) => <div role="group" aria-label={group} key={group}>
            <div className="workspace-search-group-header"><strong>{group}</strong><span className="workspace-search-count">{count}</span></div>
            {rows.map(option)}
            {seeAll && option(seeAll)}
          </div>) : recents.map(option)}
        </div>
        {searching && !waiting && !results.length && <div className="workspace-search-empty">
          <span className="workspace-search-tile"><SearchIcon src={search} /></span>
          <strong>No results for “{settled}”</strong>
          <p>Check the spelling, or search by kind: component, token, icon, pattern or layout.</p>
          {suggestions.length > 0 && <div className="workspace-search-chips">{suggestions.map(entry =>
            <button key={entry.id} type="button" onClick={() => { update(entry.label); input.current?.focus() }}>{entry.label}</button>)}</div>}
        </div>}
      </div>
      <div className="workspace-search-footer">
        <span><kbd>↑</kbd> <kbd>↓</kbd> Move</span><span><kbd>↵</kbd> Open</span><span><kbd>Esc</kbd> Close</span>
        {searching && !waiting && results.length > 0 && <button type="button" onClick={submitAll}>
          {showAll === 'all' ? `${results.length} results` : `All ${results.length} results`}
        </button>}
      </div>
    </div>}
  </div>
}

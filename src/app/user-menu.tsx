import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { menuItems, moveInMenu } from './menu-keyboard.ts'
import { setAppearance, useAppearance } from './theme.ts'
import type { Appearance } from './theme.ts'
import './user-menu.css'
import user from './assets/menu-user.svg'
import shield from './assets/menu-shield.svg'
import bell from './assets/menu-bell.svg'
import moon from './assets/menu-moon.svg'
import keyboard from './assets/menu-keyboard.svg'
import help from './assets/menu-help.svg'
import logout from './assets/menu-logout.svg'
import sun from './assets/menu-sun.svg'
import monitor from './assets/menu-monitor.svg'
import check from './assets/menu-check.svg'
import chevron from './assets/icon-chevron-down.svg'
import trash from './assets/icon-trash.svg'

export type NavigatorProfile = { name: string; email: string; role: string }

const appearanceOptions = [
  { value: 'light', label: 'Light', icon: sun },
  { value: 'dark', label: 'Dark', icon: moon },
  { value: 'system', label: 'Match system', icon: monitor },
] satisfies { value: Appearance; label: string; icon: string }[]

const settings = {
  profile: { label: 'Your profile', icon: user },
  account: { label: 'Account settings', icon: shield },
  notifications: { label: 'Notifications', icon: bell },
  shortcuts: { label: 'Keyboard shortcuts', icon: keyboard },
} as const

function Icon({ src, className = '' }: { src: string; className?: string }) {
  return <span className={`user-menu-icon ${className}`} aria-hidden="true"
    style={{ '--user-menu-icon': `url("${src}")` } as CSSProperties} />
}

export function UserMenu({ navigator, onboarding = false, hasUnsavedChanges = false, onSignOut, onClearWorkspace }: {
  navigator: NavigatorProfile; onboarding?: boolean; hasUnsavedChanges?: boolean; onSignOut: () => void
  onClearWorkspace?: (() => boolean) | undefined
}) {
  const [open, setOpen] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [dialog, setDialog] = useState<keyof typeof settings | 'signout' | 'clear-workspace'>()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const appearanceTrigger = useRef<HTMLButtonElement>(null)
  const appearanceMenu = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef<'first' | 'last'>('first')
  const focusSubmenu = useRef(false)
  const hoverTimer = useRef<number>(undefined)
  const id = useId()
  const appearance = useAppearance()
  const initials = navigator.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()

  function closeMenu(returnFocus = true) {
    window.clearTimeout(hoverTimer.current)
    setAppearanceOpen(false)
    setOpen(false)
    if (returnFocus) trigger.current?.focus()
  }

  function closeAppearance() {
    window.clearTimeout(hoverTimer.current)
    setAppearanceOpen(false)
    appearanceTrigger.current?.focus()
  }

  function openMenu(first: 'first' | 'last' = 'first') {
    initialFocus.current = first
    window.dispatchEvent(new Event('polaris:account-menu-open'))
    setOpen(true)
  }

  function openAppearance() {
    window.clearTimeout(hoverTimer.current)
    if (appearanceOpen && appearanceMenu.current) {
      const items = menuItems(appearanceMenu.current)
      const selected = items.find(item => item.getAttribute('aria-checked') === 'true')
      if (selected) selected.focus()
      return
    }
    focusSubmenu.current = true
    setAppearanceOpen(true)
  }

  useLayoutEffect(() => {
    if (!open || !panel.current || !trigger.current) return
    const menu = panel.current
    function place() {
      const bounds = trigger.current?.getBoundingClientRect()
      if (!bounds) return
      const below = window.innerHeight - bounds.bottom - 24
      const above = bounds.top - 24
      const opensAbove = below < menu.scrollHeight && above > below
      menu.dataset.above = String(opensAbove)
      menu.style.setProperty('--user-menu-available', `${Math.max(0, opensAbove ? above : below)}px`)
    }
    place()
    window.addEventListener('resize', place)
    const items = menuItems(menu)
    const firstItem = initialFocus.current === 'last' ? items.at(-1) : items[0]
    firstItem?.focus()
    return () => window.removeEventListener('resize', place)
  }, [open])

  useLayoutEffect(() => {
    if (!appearanceOpen || !appearanceMenu.current) return
    if (focusSubmenu.current) {
      const items = menuItems(appearanceMenu.current)
      const selected = items.find(item => item.getAttribute('aria-checked') === 'true')
      if (selected) selected.focus()
      focusSubmenu.current = false
    }
    const menu = appearanceMenu.current
    const overflow = menu.getBoundingClientRect().bottom - window.innerHeight + 16
    if (overflow > 0) menu.style.setProperty('--submenu-offset', `-${overflow}px`)
  }, [appearanceOpen])

  useEffect(() => {
    if (!open) return
    function dismiss(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) closeMenu()
    }
    document.addEventListener('click', dismiss)
    return () => {
      document.removeEventListener('click', dismiss)
      window.clearTimeout(hoverTimer.current)
    }
  }, [open])

  useEffect(() => {
    if (dialog) dialogRef.current?.showModal()
  }, [dialog])

  useEffect(() => {
    if (onboarding || dialog) return
    function shortcuts(event: KeyboardEvent) {
      const target = event.target
      if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey
        || (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select')))) return
      event.preventDefault()
      closeMenu(false)
      setDialog('shortcuts')
    }
    document.addEventListener('keydown', shortcuts)
    return () => document.removeEventListener('keydown', shortcuts)
  }, [onboarding, dialog])

  function showDialog(next: NonNullable<typeof dialog>) {
    closeMenu()
    setDialog(next)
  }

  return <div className="user-menu" data-onboarding={onboarding} ref={root}>
    <button type="button" className="user-menu-trigger" ref={trigger} id={`${id}-trigger`}
      aria-label={`Account menu, ${navigator.name}`} aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`}
      onClick={() => open ? closeMenu() : openMenu()} onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        if (!open) openMenu(event.key === 'ArrowUp' ? 'last' : 'first')
      }}>
      <span className="user-menu-avatar" aria-hidden="true">{initials}</span>
      {onboarding && <><span className="user-menu-name">{navigator.name}</span>
        <Icon src={chevron} className="user-menu-trigger-chevron" /></>}
    </button>
    {open && <div className="user-menu-panel" role="menu" id={`${id}-menu`} aria-labelledby={`${id}-trigger`} ref={panel}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); closeMenu() }
        else if (event.key === 'Tab') closeMenu()
        else moveInMenu(event)
      }}>
      <div className="user-menu-header" role="none">
        <span className="user-menu-avatar" aria-hidden="true">{initials}</span>
        <div><strong>{navigator.name}</strong><span className="user-menu-role">{navigator.role}</span>
          <p>{navigator.email}</p>
        </div>
      </div>
      <div className="user-menu-divider" role="separator" />
      {(onboarding ? (['profile', 'account'] as const) : (['profile', 'account', 'notifications'] as const)).map(key =>
        <button key={key} className="user-menu-item" type="button" role="menuitem" tabIndex={-1} onClick={() => showDialog(key)}
          onFocus={() => setAppearanceOpen(false)}
          onPointerEnter={() => setAppearanceOpen(false)}><Icon src={settings[key].icon} />{settings[key].label}</button>)}
      <div className="user-menu-appearance" role="none"
        onPointerLeave={event => {
          window.clearTimeout(hoverTimer.current)
          if (!event.currentTarget.contains(document.activeElement)) setAppearanceOpen(false)
        }}>
        <button type="button" className="user-menu-item" role="menuitem" tabIndex={-1} ref={appearanceTrigger}
          id={`${id}-appearance-trigger`} aria-haspopup="menu" aria-expanded={appearanceOpen} aria-controls={`${id}-appearance`}
          onClick={openAppearance}
          onPointerEnter={event => {
            if (event.pointerType !== 'mouse' || appearanceOpen) return
            hoverTimer.current = window.setTimeout(() => setAppearanceOpen(true), 150)
          }}
          onKeyDown={event => { if (event.key === 'ArrowRight') { event.preventDefault(); openAppearance() } }}>
          <Icon src={moon} />Appearance
          <span className="user-menu-value">{appearance === 'system' ? 'System' : appearanceOptions.find(option => option.value === appearance)?.label}</span>
          <Icon src={chevron} className="user-menu-submenu-chevron" />
        </button>
        {appearanceOpen && <div className="user-menu-panel user-menu-submenu" role="menu" id={`${id}-appearance`}
          aria-labelledby={`${id}-appearance-trigger`} ref={appearanceMenu} onKeyDown={event => {
            if (event.key === 'Tab') return
            event.stopPropagation()
            if (event.key === 'Escape' || event.key === 'ArrowLeft') { event.preventDefault(); closeAppearance() }
            else moveInMenu(event)
          }}>
          <p className="user-menu-group-label" role="none">Appearance</p>
          {appearanceOptions.map(option => <button key={option.value} className="user-menu-item" type="button"
            role="menuitemradio" tabIndex={-1} aria-checked={appearance === option.value}
            onClick={() => setAppearance(option.value)}>
            <Icon src={option.icon} />{option.label}
            {appearance === option.value && <Icon src={check} className="user-menu-selected" />}
          </button>)}
        </div>}
      </div>
      <div className="user-menu-divider" role="separator" />
      {!onboarding && <button className="user-menu-item" type="button" role="menuitem" tabIndex={-1}
        onClick={() => showDialog('shortcuts')}><Icon src={keyboard} />Keyboard shortcuts<span className="user-menu-value">?</span></button>}
      <a className="user-menu-item" role="menuitem" tabIndex={-1} href="?help=1" target="_blank" rel="noopener"
        aria-label="Help and docs, opens in a new tab" onClick={() => closeMenu()}><Icon src={help} />Help and docs</a>
      <div className="user-menu-divider" role="separator" />
      {onClearWorkspace && <button className="user-menu-item user-menu-destructive" type="button" role="menuitem" tabIndex={-1}
        aria-haspopup="dialog" onClick={() => showDialog('clear-workspace')}><Icon src={trash} />Clear workspace</button>}
      <button className="user-menu-item" type="button" role="menuitem" tabIndex={-1}
        onClick={() => hasUnsavedChanges ? showDialog('signout') : onSignOut()}><Icon src={logout} />Sign out</button>
    </div>}
    <dialog className="user-menu-dialog" ref={dialogRef} aria-labelledby={`${id}-dialog-title`}
      aria-describedby={dialog === 'clear-workspace' ? `${id}-clear-description` : undefined} onClose={() => {
      setDialog(undefined)
      trigger.current?.focus()
    }}>
      {dialog && <>
        <h2 id={`${id}-dialog-title`}>{dialog === 'signout' ? 'Sign out and lose unsaved changes?'
          : dialog === 'clear-workspace' ? 'Clear this workspace?' : settings[dialog].label}</h2>
        {dialog === 'profile' && <dl><dt>Name</dt><dd>{navigator.name}</dd><dt>Email</dt><dd>{navigator.email}</dd><dt>Role</dt><dd>{navigator.role}</dd></dl>}
        {dialog === 'account' && <><p>Signed in as {navigator.email}.</p><p>This preview uses a local account. Account management is unavailable.</p></>}
        {dialog === 'notifications' && <p>Polaris shows action results in the bottom-right corner. Press F6 or Alt + Shift + N to reach them.</p>}
        {dialog === 'shortcuts' && <dl>
          <dt>Open keyboard shortcuts</dt><dd><kbd>?</kbd></dd>
          <dt>Focus notifications</dt><dd><kbd>F6</kbd> or <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>N</kbd></dd>
          <dt>Search the workspace</dt><dd><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>K</kbd></dd>
          <dt>Move between menu items</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd>
          <dt>Open Appearance</dt><dd><kbd>→</kbd></dd>
          <dt>Close a menu</dt><dd><kbd>Esc</kbd></dd>
        </dl>}
        {dialog === 'signout' && <p>Your current unsaved workspace changes will be discarded.</p>}
        {dialog === 'clear-workspace' && <p id={`${id}-clear-description`}>This permanently deletes the workspace and its drafts, saved versions, and published versions from this browser. You’ll stay signed in and return to setup.</p>}
        <div className="user-menu-dialog-actions">
          <button type="button" className="onboarding-button" onClick={() => dialogRef.current?.close()}>
            {dialog === 'signout' ? 'Keep editing' : dialog === 'clear-workspace' ? 'Cancel' : 'Close'}</button>
          {dialog === 'signout' && <button type="button" className="onboarding-button" data-primary="true" onClick={onSignOut}>Sign out</button>}
          {dialog === 'clear-workspace' && <button type="button" className="onboarding-button entity-delete-button"
            onClick={() => { if (onClearWorkspace?.()) dialogRef.current?.close() }}>Clear workspace</button>}
        </div>
      </>}
    </dialog>
  </div>
}

export function PolarisHelp() {
  return <main className="onboarding onboarding-body">
    <h1>Polaris help and docs</h1>
    <section className="onboarding-panel"><h2>Set up a workspace</h2>
      <p>Use Polaris defaults, start empty, or import foundation tokens from JSON files. Review which items to include before importing.</p>
    </section>
    <section className="onboarding-panel"><h2>Use your workspace</h2>
      <p>Open the Polaris navigation to find Foundations, Components, and Library. Use the account menu to change Appearance or view keyboard shortcuts.</p>
    </section>
  </main>
}

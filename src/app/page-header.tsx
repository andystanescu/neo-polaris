import { Fragment, useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, Ref } from 'react'
import { menuItems, moveInMenu } from './menu-keyboard.ts'
import more from './assets/header-more.svg'
import separator from './assets/header-separator.svg'
import clock from './assets/icon-clock.svg'
import checkCircle from './assets/icon-check-circle.svg'
import warning from './assets/icon-alert-triangle.svg'
import restore from './assets/icon-rotate-ccw.svg'
import lock from './assets/icon-lock.svg'
import discardIcon from './assets/icon-trash.svg'
import downloadIcon from './assets/icon-export.svg'
import chevronDown from './assets/icon-chevron-down.svg'
import { Tooltip } from './tooltip.tsx'
import './page-header.css'

export type BreadcrumbLink = { label: string; href: string }
export type HeaderAction = { label: string; icon?: string; iconOnly?: boolean; opensDialog?: boolean; destructive?: boolean } & (
  { href: string; onClick?: never; disabled?: never } | { href?: never; onClick: () => void; disabled?: boolean; disabledReason?: string }
)

export type HeaderMenuAction = { label: string; menuActions: HeaderAction[]; icon?: string; iconOnly?: boolean;
  disabled?: boolean; disabledReason?: string }
type HeaderTab = { id: string; label: string; href: string }
type EditAction = { onClick: () => void; disabled?: boolean; disabledReason?: string; opensDialog?: boolean; label?: string }
type EditableActions = { discard: EditAction; download: EditAction | HeaderMenuAction; save: EditAction }

function HeaderIcon({ src }: { src: string }) {
  return <span className="page-header-icon" aria-hidden="true"
    style={{ '--page-header-icon': `url("${src}")` } as CSSProperties} />
}

function HeaderButton({ action, primary = false, tertiary = false, mobileOverflow = false }: {
  action: HeaderAction | HeaderMenuAction; primary?: boolean; tertiary?: boolean; mobileOverflow?: boolean
}) {
  const tooltipId = useId()
  if ('menuActions' in action) return <HeaderMenu label={action.label} actions={action.menuActions}
    action={action} primary={primary} tertiary={tertiary} />
  const reason = action.disabled ? action.disabledReason : undefined
  const tooltip = reason ?? (action.iconOnly ? action.label : undefined)
  const props = {
    className: 'onboarding-button page-header-action', 'data-primary': primary, 'data-tertiary': tertiary,
    'data-mobile-overflow': mobileOverflow, 'data-icon-only': action.iconOnly,
    'aria-haspopup': action.opensDialog ? 'dialog' as const : undefined,
    'aria-label': action.iconOnly ? action.label : undefined,
    'aria-describedby': tooltip ? tooltipId : undefined,
  }
  const content = <>{action.icon && <HeaderIcon src={action.icon} />}{!action.iconOnly && action.label}</>
  const button = action.href !== undefined ? <a {...props} href={action.href}>{content}</a>
    : <button {...props} type="button" disabled={action.disabled && !reason} aria-disabled={reason ? true : undefined}
      onClick={action.disabled ? undefined : action.onClick}>{content}</button>

  if (!tooltip) return button
  const anchorClass = primary ? 'page-header-tooltip-primary'
    : mobileOverflow ? 'page-header-tooltip-mobile-overflow' : undefined
  return <Tooltip id={tooltipId} label={tooltip} {...(anchorClass ? { className: anchorClass } : {})}>{button}</Tooltip>
}

function HeaderMenu({ label, actions, breadcrumb = false, narrowAction, action, primary = false, tertiary = false }: {
  label: string; actions: HeaderAction[]; breadcrumb?: boolean; narrowAction?: HeaderAction
  action?: HeaderMenuAction; primary?: boolean; tertiary?: boolean
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const openingAtEnd = useRef(false)
  const id = useId()
  const [regular, destructive] = [actions.filter(action => !action.destructive), actions.filter(action => action.destructive)]

  function dismiss(returnFocus = true) {
    setOpen(false)
    if (returnFocus) trigger.current?.focus()
  }

  useEffect(() => {
    if (!open || !menu.current) return
    const items = menuItems(menu.current)
    const focusItem = openingAtEnd.current ? items.at(-1) : items[0]
    const destination = focusItem ?? menu.current
    destination.focus()
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) dismiss(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function row(action: HeaderAction, mobileOnly = false) {
    const props = { className: 'page-header-menu-row', tabIndex: -1, role: 'menuitem', 'data-destructive': action.destructive, 'data-mobile-only': mobileOnly }
    const label = <>{action.icon && <HeaderIcon src={action.icon} />}{action.label}</>
    return action.href !== undefined
      ? <a key={action.label} {...props} href={action.href} onClick={() => dismiss()}>{label}</a>
      : <button key={action.label} {...props} type="button" disabled={action.disabled} onClick={() => {
        dismiss()
        action.onClick()
      }}>{label}</button>
  }

  const toggle = <button ref={trigger} type="button" className={action ? 'onboarding-button page-header-action' : 'page-header-menu-trigger'}
    data-primary={action && primary} data-tertiary={action && tertiary} data-icon-only={action?.iconOnly}
    id={`${id}-trigger`} aria-label={label} title={action?.disabled ? action.disabledReason ?? label : label}
    aria-disabled={action?.disabled || undefined} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => {
        if (action?.disabled) return
        openingAtEnd.current = false
        if (open) dismiss()
        else setOpen(true)
      }} onKeyDown={event => {
        if (action?.disabled || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
        event.preventDefault()
        openingAtEnd.current = event.key === 'ArrowUp'
        setOpen(true)
      }}>
      {action ? <>{action.icon && <HeaderIcon src={action.icon} />}
        {!action.iconOnly && <>{label}<HeaderIcon src={chevronDown} /></>}</> : <HeaderIcon src={more} />}
    </button>
  return <div className="page-header-menu" ref={root} data-narrow-only={!action && !actions.length} data-breadcrumb={breadcrumb}
    data-primary-action={Boolean(action && primary)}>
    {toggle}
    {open && <div ref={menu} id={id} className="page-header-menu-panel" role="menu" tabIndex={-1}
      aria-labelledby={`${id}-trigger`} onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          dismiss()
        } else if (event.key === 'Tab') dismiss()
        else moveInMenu(event)
      }}>
      {narrowAction && row(narrowAction, true)}
      {regular.map(action => row(action))}
      {destructive.length > 0 && (regular.length > 0 || narrowAction) && <div className="page-header-menu-divider" role="separator"
        data-mobile-only={!regular.length} />}
      {destructive.map(action => row(action))}
    </div>}
  </div>
}

export function Breadcrumb({ ancestors, current }: { ancestors: BreadcrumbLink[]; current: string }) {
  const hidden = ancestors.length > 3 ? ancestors.slice(1, -1) : []
  const visible = hidden.length ? [...ancestors.slice(0, 1), ...ancestors.slice(-1)] : ancestors
  return <nav aria-label="Breadcrumb" className="page-breadcrumb"><ol>
    {visible.map(({ href, label }, index) => <Fragment key={href}>
      <li><a href={href}>{label}</a><HeaderIcon src={separator} /></li>
      {index === 0 && hidden.length > 0 && <li>
        <HeaderMenu label={`Show ${hidden.length} more levels`} actions={hidden} breadcrumb />
        <HeaderIcon src={separator} />
      </li>}
    </Fragment>)}
    <li aria-current="page">{current}</li>
  </ol></nav>
}

export function PageTabs({ items, active, panelId, label }: {
  items: HeaderTab[]; active: string; panelId: string; label: string
}) {
  return <div className="page-tabs" role="tablist" aria-label={label} onKeyDown={event => {
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'))
    const current = tabs.findIndex(tab => tab === event.target)
    if (current < 0) return
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (current + 1) % tabs.length; break
      case 'ArrowLeft': next = (current - 1 + tabs.length) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    event.preventDefault()
    tabs[next]?.focus()
    tabs[next]?.click()
  }}>
    {items.map(tab => <a key={tab.id} id={`${panelId}-${tab.id}`} href={tab.href} role="tab"
      tabIndex={tab.id === active ? 0 : -1} aria-selected={tab.id === active} aria-controls={panelId}
      onKeyDown={event => {
        if (event.key !== ' ') return
        event.preventDefault()
        event.currentTarget.click()
      }}>{tab.label}</a>)}
  </div>
}

type LifecycleStatus = 'Canonical' | 'Draft' | 'Pending evaluation' | 'Validated' | 'Evaluated with issues' | 'Deprecated'
const lifecycleIcons: Partial<Record<LifecycleStatus, string>> = {
  'Pending evaluation': clock, Validated: checkCircle, 'Evaluated with issues': warning,
}

export function StatusChip({ status, version }: { status: LifecycleStatus; version?: string }) {
  const icon = lifecycleIcons[status]
  return <span className="page-header-status" data-lifecycle={status}>
    {icon ? <HeaderIcon src={icon} /> : <span className="page-header-status-indicator" aria-hidden="true" />}
    {status}{version && ` · v${version}`}
  </span>
}

export function SaveStatus({ state, elapsed, draftStored }: {
  state: 'unsaved' | 'saving' | 'saved' | 'restored' | 'published'; elapsed?: string; draftStored?: boolean | undefined
}) {
  const labels = {
    unsaved: draftStored === true ? 'Draft autosaved' : draftStored === false ? 'Draft could not be autosaved' : 'Unsaved changes',
    saving: 'Saving…', saved: elapsed ? `Saved · ${elapsed}` : 'Saved',
    restored: draftStored === true ? 'Restored as draft · autosaved' : 'Recovery point loaded · not saved',
    published: 'Published · read-only',
  }
  const icons = { unsaved: undefined, saving: undefined, saved: checkCircle, restored: restore, published: lock }
  const icon = icons[state]
  return <span className="page-header-status" data-save-state={state} role={state === 'saved' ? undefined : 'status'}>
    {icon ? <HeaderIcon src={icon} /> : <span className="page-header-status-indicator" aria-hidden="true" />}
    {labels[state]}
  </span>
}

export type PageHeaderProps = {
  title: string; id: string; titleRef?: Ref<HTMLHeadingElement>; description?: string; meta?: string
  ancestors?: BreadcrumbLink[]; version?: string; status?: ReactNode
  control?: ReactNode
  primary?: HeaderAction | HeaderMenuAction; secondary?: HeaderAction; secondaryActions?: HeaderAction[]; tertiary?: HeaderAction; tertiaryActions?: HeaderAction[]; overflow?: HeaderAction[]
  editable?: EditableActions
  tabs?: { items: HeaderTab[]; active: string; panelId: string; label: string }
}

export function PageHeader({ title, id, titleRef, description, meta, ancestors, version, status, control, primary: customPrimary,
  secondary, secondaryActions, tertiary, tertiaryActions, overflow, tabs, editable }: PageHeaderProps) {
  const primary = editable ? { ...editable.save, label: editable.save.label ?? 'Save' } : customPrimary
  const hasOverflow = Boolean(overflow?.length)
  return <header className="page-header">
    {ancestors?.length ? <Breadcrumb ancestors={ancestors} current={title} /> : null}
    <div className="page-header-main">
      <div className="page-header-copy">
        <div className="page-header-title">
          <h1 id={id} ref={titleRef} tabIndex={-1}>{title}</h1>
          {version && <span className="onboarding-badge page-header-version">v{version}</span>}
          {status}
        </div>
        {description && <p className="page-header-description">{description}</p>}
        {meta && <p className="page-header-meta">{meta}</p>}
        {control}
      </div>
      {(primary || secondary || secondaryActions?.length || tertiary || tertiaryActions?.length || hasOverflow) && <div className="page-header-actions" role="group" aria-label="Page actions">
        {(hasOverflow || (primary && secondary)) && <HeaderMenu label="More actions" actions={overflow ?? []}
          {...(primary && secondary ? { narrowAction: secondary } : {})} />}
        {tertiary && <HeaderButton action={tertiary} tertiary />}
        {tertiaryActions?.map(action => <HeaderButton key={action.label} action={action} tertiary />)}
        {editable && <>
          <HeaderButton tertiary action={{ ...editable.discard, label: editable.discard.label ?? 'Discard', icon: discardIcon, iconOnly: true }} />
          <HeaderButton tertiary action={{ ...editable.download, label: editable.download.label ?? 'Download', icon: downloadIcon, iconOnly: true }} />
        </>}
        {secondary && <HeaderButton action={secondary} mobileOverflow={Boolean(primary)} />}
        {secondaryActions?.map(action => <HeaderButton key={action.label} action={action} />)}
        {primary && <HeaderButton action={primary} primary />}
      </div>}
    </div>
    {tabs && <PageTabs {...tabs} />}
  </header>
}

import { useId, type ReactNode, type Ref } from 'react'

export function PalettePanel({ title, titleAction, action, className, children }: {
  title: string; titleAction?: ReactNode; action?: ReactNode; className?: string; children: (headingId: string) => ReactNode
}) {
  const headingId = useId()
  const heading = <h2 id={headingId}>{title}</h2>
  return <section className={`onboarding-panel palettes-panel${className ? ` ${className}` : ''}`} aria-labelledby={headingId}>
    <header className="palettes-heading">
      {titleAction ? <div className="palettes-heading-title">{heading}{titleAction}</div> : heading}
      {action}
    </header>
    {children(headingId)}
  </section>
}

export function PalettePanelAction({ label, expanded, disabled, onClick, buttonRef }: {
  label: string; expanded: boolean; disabled?: boolean; onClick: () => void; buttonRef?: Ref<HTMLButtonElement>
}) {
  return <button ref={buttonRef} className="onboarding-button palette-panel-action" data-tertiary="true" type="button"
    aria-expanded={expanded} disabled={disabled} onClick={onClick}>
    <span className="palette-action-icon" aria-hidden="true" />
    {expanded ? 'Cancel' : label}
  </button>
}

export function PaletteList({ labelledBy, children, className }: {
  labelledBy: string; children: ReactNode; className?: string
}) {
  return <ul className={`palette-list${className ? ` ${className}` : ''}`} role="listbox" aria-labelledby={labelledBy}
    onKeyDown={event => {
      const options = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'))
      const index = options.findIndex(option => option === event.target)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : event.key === 'ArrowUp' ? Math.max(0, index - 1)
        : event.key === 'ArrowDown' ? Math.min(options.length - 1, index + 1) : undefined
      if (next === undefined || !options[next]) return
      event.preventDefault()
      options[next].click()
    }}>{children}</ul>
}

export function PaletteOption({ name, detail, badge, accessibleBadge, selected, focused, onSelect, itemRef, compact = false, children }: {
  name: string; detail: string; badge?: ReactNode; accessibleBadge?: string | undefined; selected: boolean; focused: boolean
  onSelect: () => void; itemRef?: Ref<HTMLLIElement>; compact?: boolean; children?: ReactNode
}) {
  return <li ref={itemRef} role="option" aria-selected={selected} aria-label={[name, detail, accessibleBadge].filter(Boolean).join(', ')}
    tabIndex={focused ? 0 : -1} onClick={event => { onSelect(); event.currentTarget.focus() }}
    onKeyDown={event => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      onSelect()
    }} className="palette-item" data-compact={compact}>
    <div className="palette-title"><strong title={name}>{name}</strong>{badge}</div>
    <span className="palette-detail">{detail}</span>
    {children}
  </li>
}

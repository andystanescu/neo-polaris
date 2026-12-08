import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { PolarisCompass } from './polaris-compass.tsx'
import { brandLogo, resolvedLogoPaints, type Branding, type LogoTokens } from '../domain/branding.ts'
import { useLogoArtwork } from './logo-artwork.tsx'

export type NavigationItem = { id: string; label: string; icon: string }

function Brand() {
  return <><PolarisCompass width={28} height={28} /><span className="polaris-island-label">Polaris</span></>
}

export function PolarisIsland() {
  return <div className="polaris-island"><Brand /></div>
}

export function FloatingNavigation({ items, current, profile, workspace, onNavigate, branding, brandTokens }: {
  items: readonly NavigationItem[]
  current: string
  profile: string
  workspace: string
  onNavigate: (id: string) => void
  branding?: Branding | undefined
  brandTokens?: LogoTokens | undefined
}) {
  const preference = `polaris.navigation.${profile}`
  const [expanded, setExpanded] = useState(() => {
    try { return localStorage.getItem(preference) === 'expanded' } catch { return false }
  })
  const region = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const navigationId = useId()
  const logo = useLogoArtwork(branding && (expanded ? brandLogo(branding, 'dark') : branding.small),
    branding && brandTokens ? resolvedLogoPaints(branding, brandTokens, 'dark') : undefined)

  useEffect(() => {
    if (!expanded) return
    function dismiss(event: MouseEvent) {
      if (region.current?.contains(event.target as Node)) return
      if (event.target instanceof Element && event.target.closest('.user-menu')) return
      setExpanded(false)
      trigger.current?.focus()
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setExpanded(false)
      trigger.current?.focus()
    }
    document.addEventListener('click', dismiss)
    document.addEventListener('keydown', escape)
    function closeForAccountMenu() { setExpanded(false) }
    window.addEventListener('polaris:account-menu-open', closeForAccountMenu)
    return () => {
      document.removeEventListener('click', dismiss)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('polaris:account-menu-open', closeForAccountMenu)
    }
  }, [expanded])

  useEffect(() => {
    try { localStorage.setItem(preference, expanded ? 'expanded' : 'collapsed') } catch { /* Storage may be unavailable. */ }
  }, [expanded, preference])

  function moveFocus(event: ReactKeyboardEvent<HTMLElement>) {
    const links = Array.from(event.currentTarget.querySelectorAll('a'))
    const index = links.findIndex(link => link === event.target)
    if (index < 0) return
    let next: number
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % links.length; break
      case 'ArrowUp': next = (index - 1 + links.length) % links.length; break
      case 'Home': next = 0; break
      case 'End': next = links.length - 1; break
      default: return
    }
    event.preventDefault()
    links[next]?.focus()
  }

  return <div className="floating-navigation" ref={region} data-expanded={expanded}>
    <button className="polaris-island" ref={trigger} type="button" aria-label="Polaris navigation"
      aria-expanded={expanded} aria-controls={navigationId} onClick={() => setExpanded(value => !value)}>
      {logo?.url ? <><img className="branding-artwork" src={logo.url} width={expanded ? undefined : 28} height={28} alt="" />
        {!expanded && <span className="polaris-island-label">{branding?.name || workspace}</span>}</> : <Brand />}
      <span className="floating-menu-icon" aria-hidden="true"><span /><span /><span /></span>
    </button>
    <nav id={navigationId} aria-label="Workspace navigation" className="floating-rail" onKeyDown={moveFocus}>
      {expanded && <div className="floating-workspace"><span className="onboarding-overline">Workspace</span><strong>{workspace}</strong></div>}
      <ul>{items.map(item => <li key={item.id}>
        <a href={`#${item.id}`} aria-current={current === item.id ? 'page' : undefined} onClick={event => {
          if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
          event.preventDefault()
          onNavigate(item.id)
          if (expanded) {
            setExpanded(false)
            trigger.current?.focus()
          }
        }}>
          <span className="floating-icon" aria-hidden="true" style={{ maskImage: `url("${item.icon}")` }} />
          <span className="floating-label">{item.label}</span>
        </a>
      </li>)}</ul>
    </nav>
  </div>
}

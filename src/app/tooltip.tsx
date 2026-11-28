import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './tooltip.css'

type Placement = 'top' | 'bottom' | 'left' | 'right'

export function Tooltip({ id, label, children, placement = 'bottom', className }: {
  id: string; label: string; children: ReactNode; placement?: Placement; className?: string
}) {
  const [hovered, setHovered] = useState(false)
  const [hoverReady, setHoverReady] = useState(false)
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const bubble = useRef<HTMLSpanElement>(null)
  const visible = !dismissed && (focused || (hovered && hoverReady))

  useEffect(() => {
    if (!hovered || dismissed || hoverReady) return
    const timer = window.setTimeout(() => setHoverReady(true), 300)
    return () => window.clearTimeout(timer)
  }, [hovered, dismissed, hoverReady])

  useEffect(() => {
    if (!visible) return
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') setDismissed(true)
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [visible])

  useLayoutEffect(() => {
    const element = bubble.current
    if (!visible || !element) return
    const fit = () => {
      element.style.removeProperty('--tooltip-shift')
      const bounds = element.getBoundingClientRect()
      const horizontal = placement === 'top' || placement === 'bottom'
      const start = horizontal ? bounds.left : bounds.top
      const end = horizontal ? bounds.right : bounds.bottom
      const limit = horizontal ? document.documentElement.clientWidth : document.documentElement.clientHeight
      const shift = start < 8 ? 8 - start : Math.min(0, limit - 8 - end)
      element.style.setProperty('--tooltip-shift', shift + 'px')
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [label, placement, visible])

  return <span className={className ? 'tooltip-anchor ' + className : 'tooltip-anchor'}
    onMouseEnter={() => { setHovered(true); setDismissed(false) }}
    onMouseLeave={() => { setHovered(false); setHoverReady(false) }}
    onFocus={() => { setFocused(true); setDismissed(false) }}
    onBlur={() => setFocused(false)}>
    {children}
    <span ref={bubble} id={id} role="tooltip" className="tooltip" data-placement={placement} hidden={!visible}>
      {label}
    </span>
  </span>
}

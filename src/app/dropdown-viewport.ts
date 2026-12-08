export const touchDropdownLayout = '(width < 680px), (pointer: coarse)'

export function dropdownBounds(trigger: HTMLElement, preferredWidth: number, fieldBottom?: number, belowOnly = false) {
  const rect = trigger.getBoundingClientRect()
  const viewport = window.visualViewport
  const viewTop = viewport?.offsetTop ?? 0
  const viewLeft = viewport?.offsetLeft ?? 0
  const viewBottom = viewTop + (viewport?.height ?? window.innerHeight)
  const viewRight = viewLeft + (viewport?.width ?? document.documentElement.clientWidth)
  const inset = 8
  const anchorBottom = Math.max(fieldBottom ?? rect.bottom, viewTop)
  const anchorTop = Math.min(rect.top, viewBottom)
  const below = viewBottom - anchorBottom - 2 * inset
  const above = anchorTop - viewTop - 2 * inset
  const flip = !belowOnly && below < 260 && above > below
  const width = Math.max(0, Math.min(preferredWidth, viewRight - viewLeft - 2 * inset))
  const left = Math.max(viewLeft + inset, Math.min(rect.left, viewRight - inset - width))
  return { left: left + 'px', width: width + 'px', top: flip ? 'auto' : (anchorBottom + inset) + 'px',
    bottom: flip ? (window.innerHeight - anchorTop + inset) + 'px' : 'auto', maxHeight: Math.max(0, flip ? above : below) + 'px' }
}

export function observeDropdownViewport(menu: HTMLElement, update: () => void) {
  function reposition(event: Event) {
    if (event.target instanceof Node && menu.contains(event.target)) return
    update()
  }
  window.addEventListener('resize', reposition)
  window.addEventListener('scroll', reposition, true)
  const viewport = window.visualViewport
  viewport?.addEventListener('resize', update)
  viewport?.addEventListener('scroll', update)
  return () => {
    window.removeEventListener('resize', reposition)
    window.removeEventListener('scroll', reposition, true)
    viewport?.removeEventListener('resize', update)
    viewport?.removeEventListener('scroll', update)
  }
}

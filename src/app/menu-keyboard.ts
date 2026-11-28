import type { KeyboardEvent } from 'react'

export function menuItems(menu: HTMLElement) {
  return Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]'))
    .filter(item => item.closest('[role="menu"]') === menu && item.getClientRects().length > 0
      && !item.matches(':disabled, [aria-disabled="true"]'))
}

export function moveInMenu(event: KeyboardEvent<HTMLElement>) {
  const items = menuItems(event.currentTarget)
  const index = items.findIndex(item => item === event.target)
  if (index < 0) return
  let next: HTMLElement | undefined
  switch (event.key) {
    case 'ArrowDown': next = items[(index + 1) % items.length]; break
    case 'ArrowUp': next = items[(index - 1 + items.length) % items.length]; break
    case 'Home': next = items[0]; break
    case 'End': next = items.at(-1); break
    default:
      if (!/^[a-z]$/i.test(event.key) || event.ctrlKey || event.metaKey || event.altKey) return
      next = [...items.slice(index + 1), ...items.slice(0, index + 1)]
        .find(item => item.textContent?.trim().toLowerCase().startsWith(event.key.toLowerCase()))
  }
  if (next) {
    event.preventDefault()
    next.focus()
  }
}

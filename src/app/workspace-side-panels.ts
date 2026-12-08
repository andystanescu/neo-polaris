const sidePanelSelector = [
  '.home-side', '.palette-context', '.semantic-token-details', '.matrix-side-panel',
  '.docs-layout[data-reader="false"] > .doc-inspector', '.history-layout > .history-inspector',
  '.type-style-editor', '.type-scale-side', '.type-roles-summary', '.dimension-inspector',
  '.elevation-preview', '.icons-layout > :last-child', '.branding-preview', '.detailed-component-layout > :last-child',
  '.reuse-grid > :last-child', '.dependency-inspector',
].join(', ')

const correctionProperty = '--side-panel-bottom-correction'

export function keepSidePanelsPinned(main: HTMLElement, header: HTMLElement) {
  const panels = new Map<HTMLElement, number>()
  let frame = 0
  let refresh = true

  const resize = new ResizeObserver(refreshPanels)
  const mutations = new MutationObserver(refreshPanels)

  function removePanel(panel: HTMLElement) {
    resize.unobserve(panel)
    panel.style.removeProperty(correctionProperty)
    panels.delete(panel)
  }

  function update() {
    frame = 0
    if (refresh) {
      refresh = false
      const sticky = new Set([...main.querySelectorAll<HTMLElement>(sidePanelSelector)]
        .filter(panel => getComputedStyle(panel).position === 'sticky'))
      for (const panel of panels.keys()) {
        if (!sticky.has(panel)) removePanel(panel)
      }
      for (const panel of sticky) {
        if (panels.has(panel)) continue
        panels.set(panel, 0)
        resize.observe(panel)
      }
    }

    // Sticky positioning stops at the grid's bottom edge. Correct that motion
    // without taking the panel out of its column or changing its scroll box.
    const updates = [...panels].map(([panel, previous]) => {
      const inset = Number.parseFloat(getComputedStyle(panel).insetBlockStart)
      const uncorrectedTop = panel.getBoundingClientRect().top - previous
      return { panel, previous, correction: Math.max(0, inset - uncorrectedTop) }
    })
    for (const { panel, previous, correction } of updates) {
      if (correction === previous) continue
      if (correction) panel.style.setProperty(correctionProperty, `0 ${correction}px`)
      else panel.style.removeProperty(correctionProperty)
      panels.set(panel, correction)
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }

  function refreshPanels() {
    refresh = true
    schedule()
  }

  resize.observe(main)
  resize.observe(header, { box: 'border-box' })
  mutations.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-reader'] })
  window.addEventListener('resize', refreshPanels)
  window.addEventListener('scroll', schedule, { passive: true })
  update()

  return () => {
    cancelAnimationFrame(frame)
    mutations.disconnect()
    for (const panel of panels.keys()) removePanel(panel)
    resize.disconnect()
    window.removeEventListener('resize', refreshPanels)
    window.removeEventListener('scroll', schedule)
  }
}

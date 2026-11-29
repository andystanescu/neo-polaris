export type ToastTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral' | 'progress'

export type ToastNotice = {
  tone: ToastTone
  title: string
  message?: string
  stacked?: boolean
  showTimer?: boolean
  showClose?: boolean
  action?: { label: string; accessibleLabel?: string; onClick: () => void }
}

export type ToastEntry = ToastNotice & { id: number; slot: number; revision: number; leaving?: boolean }
export type ToastQueue = { visible: ToastEntry[]; pending: ToastEntry[] }
type ToastChange = { kind: 'show'; entry: ToastEntry } | { kind: 'update'; id: number; notice: ToastNotice }
  | { kind: 'dismiss' | 'remove'; id: number }

export function toastDuration({ tone, title, message, action }: ToastNotice) {
  if (tone === 'warning' || tone === 'danger' || tone === 'progress') return undefined
  const readingTime = 6000 + Math.floor((title.length + (message?.length ?? 0) + (action?.label.length ?? 0)) / 120) * 1000
  return action?.label === 'Undo' ? Math.max(10_000, readingTime) : readingTime
}

export function changeToast(queue: ToastQueue, change: ToastChange): ToastQueue {
  const { visible, pending } = queue
  if (change.kind === 'show') {
    const { entry } = change
    const duplicate = [...visible, ...pending].find(current => !current.leaving &&
      current.tone === entry.tone && current.title === entry.title && current.message === entry.message)
    if (duplicate) {
      const replace = (entries: ToastEntry[]) => entries.map(current => current === duplicate
        ? { ...entry, slot: current.slot, revision: current.revision + 1 } : current)
      return { visible: replace(visible), pending: replace(pending) }
    }
    if (visible.length < 3) return { visible: [...visible, entry], pending }
    const replace = visible.find(current => current.leaving || toastDuration(current) !== undefined)
    if (replace) return { visible: [...visible.filter(current => current !== replace), entry], pending }
    return { visible, pending: [...pending, entry] }
  }
  if (change.kind === 'update') {
    const current = [...visible, ...pending].find(entry => entry.id === change.id && !entry.leaving)
    if (!current) return queue
    const { notice } = change
    const replace = (entries: ToastEntry[]) => entries.flatMap(entry => {
      if (entry === current) return [{ ...notice, id: entry.id, slot: entry.slot, revision: entry.revision + 1 }]
      if (!entry.leaving && entry.tone === notice.tone && entry.title === notice.title && entry.message === notice.message) return []
      return [entry]
    })
    const active = replace(visible)
    const waiting = replace(pending)
    const free = 3 - active.length
    return { visible: [...active, ...waiting.slice(0, free)], pending: waiting.slice(free) }
  }
  if (change.kind === 'dismiss') {
    return { visible: visible.map(entry => entry.id === change.id ? { ...entry, leaving: true } : entry),
      pending: pending.filter(entry => entry.id !== change.id) }
  }
  const remaining = visible.filter(entry => entry.id !== change.id)
  if (remaining.length === visible.length || !pending.length) return { visible: remaining, pending }
  return { visible: [...remaining, pending[0]!], pending: pending.slice(1) }
}

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { changeToast, toastDuration, type ToastEntry, type ToastNotice } from './toast-queue.ts'
import './toast.css'

type ToastApi = {
  show: (notice: ToastNotice) => number
  update: (id: number, notice: ToastNotice) => void
  dismiss: (id: number) => void
}
const ToastContext = createContext<ToastApi | null>(null)

export function useToast() {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('ToastProvider is required for notifications.')
  return toast
}

function Toast({ entry, announce, dismiss, remove }: {
  entry: ToastEntry
  announce: (entry: ToastEntry, update: boolean) => void
  dismiss: (id: number) => void
  remove: (id: number) => void
}) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const previous = useRef<ToastEntry>(null)
  const duration = toastDuration(entry)
  const paused = hovered || focused
  const { id, revision, leaving, action } = entry

  useEffect(() => {
    if (entry.leaving) return
    announce(entry, previous.current?.tone === 'progress')
    previous.current = entry
  }, [entry, announce])

  useEffect(() => {
    if (leaving) {
      const timer = window.setTimeout(() => remove(id), 150)
      return () => window.clearTimeout(timer)
    }
    if (paused || duration === undefined) return
    const timer = window.setTimeout(() => dismiss(id), duration)
    return () => window.clearTimeout(timer)
  }, [id, revision, leaving, paused, duration, dismiss, remove])

  return <article className="toast" data-toast-id={id} data-tone={entry.tone} data-stacked={entry.stacked || undefined}
    data-leaving={leaving || undefined} data-timer-paused={paused || undefined}
    inert={leaving || undefined}
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
    }}>
    <span className="toast-tone-bar" aria-hidden="true" />
    <span className="toast-tone-icon" aria-hidden="true" />
    <div className="toast-body">
      <div className="toast-text"><p className="toast-title">{entry.title}</p>
        {entry.message && <p className="toast-message">{entry.message}</p>}
      </div>
      {action && <button type="button" className="toast-action" aria-label={action.accessibleLabel ?? action.label}
        onClick={() => { dismiss(id); action.onClick() }}>{action.label}</button>}
    </div>
    {entry.showClose !== false && <button type="button" className="toast-close" aria-label={`Close notification: ${entry.title}`}
      onClick={() => dismiss(id)}><span aria-hidden="true" /></button>}
    {entry.showTimer && duration !== undefined && <span key={revision} className="toast-timer" aria-hidden="true"
      style={{ '--toast-duration': duration + 'ms' } as CSSProperties} />}
  </article>
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, dispatch] = useReducer(changeToast, { visible: [], pending: [] })
  const [polite, setPolite] = useState({ text: '', key: 0 })
  const [assertive, setAssertive] = useState({ text: '', key: 0 })
  const region = useRef<HTMLElement>(null)
  const focusedFrom = useRef<HTMLElement>(null)
  const nextId = useRef(0)
  const announce = useCallback((entry: ToastEntry, update: boolean) => {
    const set = entry.tone === 'warning' || entry.tone === 'danger' ? setAssertive : setPolite
    const text = update ? entry.title : [entry.title, entry.message, entry.action && `${entry.action.accessibleLabel ?? entry.action.label}, button`]
      .filter(Boolean).join(' ')
    set(previous => ({ text, key: previous.key + 1 }))
  }, [])
  const dismiss = useCallback((id: number) => {
    const active = document.activeElement
    if (active?.closest('[data-toast-id]')?.getAttribute('data-toast-id') === String(id)) {
      const previous = focusedFrom.current
      if (previous?.isConnected && previous !== document.body) previous.focus()
      else document.querySelector<HTMLElement>('main h1[tabindex="-1"], main input:not(:disabled)')?.focus()
    }
    dispatch({ kind: 'dismiss', id })
  }, [])
  const remove = useCallback((id: number) => dispatch({ kind: 'remove', id }), [])
  const api = useMemo<ToastApi>(() => ({
    show(notice) {
      const id = ++nextId.current
      dispatch({ kind: 'show', entry: { ...notice, id, slot: id, revision: 0 } })
      return id
    },
    update: (id, notice) => dispatch({ kind: 'update', id, notice }),
    dismiss,
  }), [dismiss])

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || !region.current || document.querySelector('dialog:modal')) return
      const active = document.activeElement
      if (event.key === 'Escape' && region.current.contains(active)) {
        const id = active?.closest('[data-toast-id]')?.getAttribute('data-toast-id')
        if (!id) return
        event.preventDefault()
        dismiss(Number(id))
      } else if (event.key === 'F6' || (event.altKey && event.shiftKey && event.code === 'KeyN')) {
        const cards = region.current.querySelectorAll('[data-toast-id]:not([data-leaving])')
        const target = cards[cards.length - 1]?.querySelector<HTMLButtonElement>('button')
        if (!target) return
        event.preventDefault()
        if (active instanceof HTMLElement && !region.current.contains(active)) focusedFrom.current = active
        target.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [dismiss])

  return <ToastContext.Provider value={api}>
    {children}
    <section className="toast-region" aria-label="Notifications" ref={region} onFocusCapture={event => {
      if (event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) {
        focusedFrom.current = event.relatedTarget
      }
    }}>
      <div className="sr-only" role="status" aria-atomic="true"><span key={polite.key}>{polite.text}</span></div>
      <div className="sr-only" role="alert" aria-atomic="true"><span key={assertive.key}>{assertive.text}</span></div>
      {queue.visible.map(entry => <Toast key={entry.slot} entry={entry} announce={announce} dismiss={dismiss} remove={remove} />)}
    </section>
  </ToastContext.Provider>
}

import { useEffect, useId, useRef, useState } from 'react'
import check from './assets/icon-check.svg'
import alert from './assets/icon-alert-triangle.svg'

export type ImportItem = { id: string; label: string }

export type ImportArea = {
  id: string
  label: string
  items: readonly ImportItem[]
  source?: string
  detail?: string
  unsupported?: number
}

export function ImportAreaRow({ area, selected, onChange }: {
  area: ImportArea
  selected: readonly string[]
  onChange: (selected: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const checkbox = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const disclosure = useRef<HTMLButtonElement>(null)
  const detailId = useId()
  const count = area.items.length
  const found = area.unsupported ?? count
  const mixed = selected.length > 0 && selected.length < count
  const headingId = useId()

  useEffect(() => {
    if (checkbox.current) checkbox.current.indeterminate = mixed
  }, [mixed])

  const matches = <ul aria-label={`${area.label} items`}>{area.items.map(item => <li key={item.id}><label>
    <input type="checkbox" checked={selected.includes(item.id)} onChange={event => onChange(event.currentTarget.checked
      ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
    {item.label}
  </label></li>)}</ul>

  return <>
    <tr className="import-area-row">
      <th scope="row"><label>
        <input type="checkbox" ref={checkbox} disabled={!count} checked={count > 0 && selected.length === count}
          aria-checked={mixed ? 'mixed' : undefined}
          onChange={event => onChange(event.currentTarget.checked ? area.items.map(item => item.id) : [])} />
        {area.label}
      </label></th>
      <td><span className="import-mobile-label" aria-hidden="true">Source</span>{area.source ?? '—'}</td>
      <td><span className="import-mobile-label" aria-hidden="true">Found</span>
        {found ? `${found} ${found === 1 ? 'item' : 'items'}` : 'Nothing found'}
        {area.detail && <small>{area.detail}</small>}
      </td>
      <td><span className="import-mobile-label" aria-hidden="true">Status</span>
        {count > 0 && <span className="onboarding-badge" data-success="true">{area.detail ? 'From defaults' : 'Ready'}</span>}
        {area.unsupported && <span className="onboarding-badge" data-warning="true">Cannot import</span>}
        {count > 0 && <button className="import-disclosure import-disclosure-inline" type="button" aria-expanded={open} aria-controls={detailId}
          aria-label={`${open ? 'Hide' : 'Show'} ${area.label} items`}
          onClick={() => setOpen(value => !value)}>{open ? 'Hide items' : 'Show items'}</button>}
        {count > 0 && <><button className="import-disclosure import-disclosure-sheet" type="button" ref={disclosure}
          aria-haspopup="dialog" aria-label={`Show ${area.label} items`} onClick={() => {
            setSheetOpen(true)
            dialog.current?.showModal()
          }}>Show items</button>
          <dialog className="import-sheet" ref={dialog} aria-labelledby={headingId} onClose={() => {
            setSheetOpen(false)
            disclosure.current?.focus()
          }}>
            <div><h2 id={headingId}>{area.label}</h2>
              <button className="onboarding-button" type="button" onClick={() => dialog.current?.close()}>Done</button></div>
            {sheetOpen && matches}
          </dialog></>}
      </td>
    </tr>
    {count > 0 && <tr className="import-area-details" id={detailId} hidden={!open}><td colSpan={4}>
      {open && matches}
    </td></tr>}
  </>
}

export type ImportTaskStatus = 'waiting' | 'running' | 'done' | 'failed' | 'skipped'

const statusLabels: Record<ImportTaskStatus, string> = {
  waiting: 'Waiting', running: 'In progress', done: 'Done', failed: 'Failed', skipped: 'Skipped',
}

export function ImportTaskRow({ label, status, detail, count, onRetry, onSkip }: {
  label: string
  status: ImportTaskStatus
  detail?: string
  count?: { completed: number; total: number }
  onRetry?: () => void
  onSkip?: () => void
}) {
  return <li className="import-task-row" data-status={status}>
    <span className="import-task-icon" aria-hidden="true">
      {status === 'done' && <img src={check} width={16} height={16} alt="" />}
      {status === 'failed' && <img src={alert} width={16} height={16} alt="" />}
    </span>
    <div className="onboarding-grow">
      <strong>{label}</strong>
      {detail && <small>{detail}</small>}
    </div>
    <span className="import-task-status">
      {statusLabels[status]}{status === 'running' && count && <span aria-hidden="true"> · {count.completed}/{count.total}</span>}
    </span>
    {status === 'failed' && (onRetry || onSkip) && <div className="import-task-actions">
      {onRetry && <button className="onboarding-button" type="button" onClick={onRetry}>Retry {label}</button>}
      {onSkip && <button className="import-disclosure" type="button" aria-label={`Skip ${label}`} onClick={onSkip}>Skip</button>}
    </div>}
  </li>
}

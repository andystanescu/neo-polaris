import { useState, type ReactNode } from 'react'
import { IconButton } from './icon-button.tsx'
import close from './assets/icon-x.svg'
import './version-issues.css'

export function VersionIssues({ issues, dismissKey, revision, onDismiss }: {
  issues: readonly (string | undefined)[]
  dismissKey?: string
  revision?: string
  onDismiss?: () => void
}) {
  const messages = [...new Set(issues.filter((message): message is string => Boolean(message)))]
  if (!messages.length) return null
  const content = <div className="version-issues-content" role="status">
    <strong>{messages.length === 1 ? 'Needs attention' : 'Issues to review'}</strong>
    <ul>{messages.map(message => <li key={message}>{message}</li>)}</ul>
  </div>
  if (dismissKey === undefined && !onDismiss) return <div className="version-issues">{content}</div>
  const signature = JSON.stringify([revision, [...messages].sort()])
  return <DismissibleVersionIssues key={dismissKey} storageKey={dismissKey} signature={signature} onDismiss={onDismiss}>
    {content}
  </DismissibleVersionIssues>
}

function DismissibleVersionIssues({ storageKey, signature, onDismiss, children }: {
  storageKey: string | undefined
  signature: string
  onDismiss: (() => void) | undefined
  children: ReactNode
}) {
  const key = storageKey === undefined ? undefined : 'polaris:dismissed-version-issues:' + storageKey
  const [dismissed, setDismissed] = useState(() => {
    if (key === undefined) return undefined
    try { return sessionStorage.getItem(key) ?? undefined } catch { return undefined }
  })
  if (dismissed === signature) return null
  return <div className="version-issues version-issues-dismissible">
    {children}
    <IconButton label="Dismiss warning" variant="tertiary" onClick={event => {
      event.currentTarget.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true })
      setDismissed(signature)
      if (key !== undefined) {
        try { sessionStorage.setItem(key, signature) } catch { /* Dismiss locally when storage is unavailable. */ }
      }
      onDismiss?.()
    }}><img src={close} alt="" width={16} height={16} /></IconButton>
  </div>
}

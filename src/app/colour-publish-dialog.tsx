import { useId, useState, type RefObject } from 'react'
import type { reviewColourPublication } from '../domain/colour-publication.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import { VersionIssues } from './version-issues.tsx'

export function ColourPublishDialog({ dialog, label, review, onPublish, onClose }: {
  dialog: RefObject<HTMLDialogElement | null>; label: string | undefined
  review: ReturnType<typeof reviewColourPublication> | undefined
  onPublish: () => boolean; onClose: () => void
}) {
  const id = useId()
  const [showAll, setShowAll] = useState(false)
  const failures = review?.failures ?? []
  return <dialog className="colour-restore-dialog colour-publish-dialog" ref={dialog} aria-labelledby={id + '-title'}
    aria-describedby={id + '-summary'} onClose={() => {
      setShowAll(false)
      onClose()
    }}>
    <h2 id={id + '-title'}>Publish {label}?</h2>
    <p id={id + '-summary'}>Components, other library items, the Colours documentation and React exports will use this version.</p>
    {review?.incomplete && <VersionIssues issues={[review.unresolved.length
      ? 'Incomplete semantic mappings: ' + review.unresolved.map(tokenPath).join(', ') + '.'
      : 'This version was saved with incomplete semantic mappings.']} />}
    {failures.length > 0 && <section className="colour-publish-warning" aria-labelledby={id + '-warning'}>
      <h3 id={id + '-warning'}>{failures.length} semantic WCAG AA {failures.length === 1 ? 'warning' : 'warnings'}</h3>
      <ul>{(showAll ? failures : failures.slice(0, 6)).map(({ foreground, background, mode, ratio, threshold }) =>
        <ComplianceRow key={`${foreground}:${background}:${mode}`} size="compact" result="warning"
          check={`${tokenPath(foreground)} on ${tokenPath(background)} · ${mode === 'light' ? 'Light' : 'Dark'}`}
          criterion={`${threshold}:1 required`} value={`${ratio.toFixed(2)}:1`} />)}</ul>
      {failures.length > 6 && <button className="history-text-button" type="button" onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Show fewer' : `Show all ${failures.length} warnings`}</button>}
    </section>}
    <div className="colour-restore-actions">
      <button className="onboarding-button" type="button" autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
      <button className="onboarding-button" type="button" data-primary="true" disabled={!review}
        onClick={() => { if (onPublish()) dialog.current?.close() }}>Publish version</button>
    </div>
  </dialog>
}

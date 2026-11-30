import { useId, useState, type RefObject } from 'react'
import type { reviewColourPublication } from '../domain/colour-publication.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'

export function ColourPublishDialog({ dialog, label, review, onPublish, onClose }: {
  dialog: RefObject<HTMLDialogElement | null>; label: string | undefined
  review: ReturnType<typeof reviewColourPublication> | undefined
  onPublish: (acknowledged: boolean) => boolean; onClose: () => void
}) {
  const id = useId()
  const [acknowledged, setAcknowledged] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const failures = review?.failures ?? []
  const ready = review?.ready === true
  return <dialog className="colour-restore-dialog colour-publish-dialog" ref={dialog} aria-labelledby={id + '-title'}
    aria-describedby={id + '-summary'} onClose={() => {
      setAcknowledged(false)
      setShowAll(false)
      onClose()
    }}>
    <h2 id={id + '-title'}>Publish {label}?</h2>
    <p id={id + '-summary'}>{ready ? 'The Library’s Colours documentation and React export will use this version.'
      : 'Complete the semantic mappings and save the version before publishing.'}</p>
    {ready && failures.length > 0 && <section className="colour-publish-warning" aria-labelledby={id + '-warning'}>
      <h3 id={id + '-warning'}>{failures.length} failed semantic WCAG AA {failures.length === 1 ? 'check' : 'checks'}</h3>
      <ul>{(showAll ? failures : failures.slice(0, 6)).map(({ foreground, background, mode, ratio, threshold }) =>
        <ComplianceRow key={`${foreground}:${background}:${mode}`} size="compact" result="fail"
          check={`${tokenPath(foreground)} on ${tokenPath(background)} · ${mode === 'light' ? 'Light' : 'Dark'}`}
          criterion={`${threshold}:1 required`} value={`${ratio.toFixed(2)}:1`} />)}</ul>
      {failures.length > 6 && <button className="history-text-button" type="button" onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Show fewer' : `Show all ${failures.length} failed checks`}</button>}
      <label className="colour-publish-acknowledgement">
        <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.currentTarget.checked)} />
        I acknowledge these contrast failures and want to publish this version.
      </label>
    </section>}
    <div className="colour-restore-actions">
      <button className="onboarding-button" type="button" autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
      <button className="onboarding-button" type="button" data-primary="true" disabled={!ready || (failures.length > 0 && !acknowledged)}
        onClick={() => { if (onPublish(acknowledged)) dialog.current?.close() }}>Publish version</button>
    </div>
  </dialog>
}

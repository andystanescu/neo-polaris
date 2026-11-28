import type { Ref } from 'react'
import type { Shade } from '../domain/colours.ts'
import lock from './assets/icon-lock.svg'
import alert from './assets/icon-alert-triangle.svg'
import './colour-swatch.css'

export function ColourSwatch({ shade, hex, locked, selected, failsChecks = false, token, onSelect, buttonRef }: {
  shade: Shade; hex: string | undefined; locked: boolean; selected: boolean; failsChecks?: boolean
  token: string; onSelect: () => void; buttonRef: Ref<HTMLButtonElement>
}) {
  const kind = !hex ? 'Missing' : shade === 500 ? 'Base' : locked ? 'Locked' : 'Generated'
  return <button type="button" role="option" className="colour-swatch" ref={buttonRef}
    aria-selected={selected} tabIndex={selected ? 0 : -1} onClick={onSelect} data-kind={kind}
    data-search-target={encodeURIComponent(token)}
    aria-label={[shade, hex?.toUpperCase(), kind, failsChecks && 'Fails checks'].filter(Boolean).join(', ')}>
    <span className="colour-swatch-chip" style={{ backgroundColor: hex }} />
    <span className="colour-swatch-label">
      {kind === 'Base' && <span className="colour-swatch-base" aria-hidden="true" />}
      {kind === 'Locked' && <img src={lock} alt="" width="12" height="12" />}
      {shade}
    </span>
    {failsChecks && <span className="colour-swatch-fail"><img src={alert} alt="" width="12" height="12" /></span>}
  </button>
}

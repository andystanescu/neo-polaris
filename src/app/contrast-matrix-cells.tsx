import type { CSSProperties, ReactNode, Ref } from 'react'
import { isMatrixPair, matrixResult, matrixResults, type MatrixPair, type MatrixMode, type MatrixResult } from '../domain/contrast-matrix.ts'
import { tokenPath } from './token-mapping-row.tsx'
import { matrixTokenLabel } from './contrast-matrix-labels.ts'
import type { ColourToken } from '../domain/foundations.ts'

export function MatrixResultIcon({ result }: { result: 'fails' | 'close' | 'pass' }) {
  return <span className="matrix-result-icon" data-result={result} aria-hidden="true" />
}

function MatrixSample({ foreground, background, children }: {
  foreground: string | undefined; background: string | undefined; children: ReactNode
}) {
  const paint = foreground && background ? { color: foreground, backgroundColor: background } as CSSProperties : undefined
  return <span className="matrix-sample" style={paint} data-unresolved={!paint}>
    {paint ? children : '—'}
  </span>
}

export function MatrixRowHeader({ token }: { token: ColourToken }) {
  return <th scope="row" role="rowheader" className="matrix-token">
    <span>{matrixTokenLabel(token)}</span>
    <code>{tokenPath(token)}</code>
  </th>
}

export function MatrixCell({ pair, mode, foreground, background, selected, filtered, showRatios, buttonRef, onSelect, onInspect }: {
  pair: MatrixPair; mode: MatrixMode; foreground: string | undefined; background: string | undefined
  selected: boolean; filtered: boolean; showRatios: boolean; buttonRef: Ref<HTMLButtonElement>; onSelect: () => void; onInspect: () => void
}) {
  const result = matrixResult(pair, mode)
  const counts = isMatrixPair(pair)
  const ratio = pair.ratios[mode]?.toFixed(2)
  const blank = filtered && !counts
  const name = `${matrixTokenLabel(pair.foreground)} on ${matrixTokenLabel(pair.background)}`
  const measurement = ratio ? `, ${ratio} to 1` : ''
  const label = `${name}, ${tokenPath(pair.foreground)} on ${tokenPath(pair.background)}, ${counts ? `${matrixResults[result]}${measurement}${pair.exempt ? '' : `, needs ${pair.threshold} to 1`}`
    : pair.excluded ? 'not allowed' : `not used together${blank ? '' : measurement}`}`
  return <td role="gridcell" aria-selected={selected} data-selected={selected} data-result={counts ? result : undefined} className="matrix-grid-cell">
    <button type="button" data-pair={pair.key} className="matrix-cell" ref={buttonRef} tabIndex={selected ? 0 : -1}
      aria-label={label} title={label} onClick={onSelect} onKeyDown={event => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        onInspect()
      }}>
      {!blank && <><MatrixSample foreground={foreground} background={background}>
        {pair.group === 'text' ? 'Aa' : pair.group === 'icon'
          ? <span className="matrix-icon-sample" /> : <span className="matrix-border-sample" />}
      </MatrixSample>
      <span className="matrix-cell-ratio" data-result={counts ? result : undefined}>
        {counts && (result === 'fails' || result === 'close' || result === 'pass') && <MatrixResultIcon result={result} />}
        {pair.excluded ? 'Not allowed' : showRatios || !counts ? ratio ?? '—' : result === 'exempt' ? '—' : matrixResults[result]}
      </span></>}
    </button>
  </td>
}

export function ContrastCell({ label, ratio, result, note, selected }: {
  label: string; ratio: number | undefined; result: MatrixResult; note: string; selected: boolean
}) {
  return <div className="matrix-ratio-card">
    <span>{label}</span>
    <div className="matrix-ratio-value" data-result={result} data-selected={selected} aria-label={`${label}, ${matrixResults[result]}, ${note}`}>
      <strong>{ratio?.toFixed(2) ?? '—'}</strong>
      <code>{note}</code>
    </div>
  </div>
}

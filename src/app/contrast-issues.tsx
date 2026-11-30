import { matrixGroups, matrixResult, matrixUsageCount, summariseMatrix, type MatrixGroup, type MatrixMode, type MatrixPair } from '../domain/contrast-matrix.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { MatrixResultIcon } from './contrast-matrix-cells.tsx'
import { matrixTokenLabel } from './contrast-matrix-labels.ts'
import { tokenPath } from './token-mapping-row.tsx'

export function ContrastIssues({ pairs, mode, selected, group, columns, scope, onSelect }: {
  pairs: readonly MatrixPair[]; mode: MatrixMode; selected?: MatrixPair | undefined; group: MatrixGroup
  columns: readonly ColourToken[]; scope: string; onSelect: (pair: MatrixPair) => void
}) {
  const totals = summariseMatrix(pairs, mode)
  const ranked = [...pairs].sort((left, right) => matrixUsageCount(right) - matrixUsageCount(left))
  const failures = ranked.filter(pair => matrixResult(pair, mode) === 'fails')
  const close = ranked.filter(pair => matrixResult(pair, mode) === 'close')
  const closeInScope = close.filter(pair => columns.includes(pair.background)).length
  const mostUsed = close[0]
  const pairName = (pair: MatrixPair) => `${matrixTokenLabel(pair.foreground)} on ${matrixTokenLabel(pair.background)}`
  const heading = failures.length ? `${failures.length} WCAG AA ${failures.length === 1 ? 'warning' : 'warnings'} in ${mode} mode`
    : totals.pass + totals.close + totals.exempt ? `No WCAG AA warnings in ${mode} mode` : 'No pairs can be checked yet'

  function issue(pair: MatrixPair, result: 'fails' | 'close') {
    const uses = matrixUsageCount(pair)
    const action = pair.group !== group ? `Go to ${matrixGroups[pair.group]}` : result === 'fails' ? 'See fix' : 'Inspect'
    return <div key={pair.key} className="matrix-issue" data-selected={selected?.key === pair.key}>
      <MatrixResultIcon result={result} />
      <div><strong>{pairName(pair)}{result === 'fails' && ' · Too faint'}</strong>
        <p>{tokenPath(pair.foreground)} on {tokenPath(pair.background)} · {pair.ratios[mode]?.toFixed(2)} of {pair.threshold} needed
          {' · '}{uses ? `${uses.toLocaleString()} ${uses === 1 ? 'use' : 'uses'}` : 'not used yet'}</p></div>
      <button className="onboarding-button" type="button" onClick={() => onSelect(pair)}
        aria-label={`${action} for ${pairName(pair)}`}>{action}</button>
    </div>
  }

  return <section className="matrix-issues" aria-label="Contrast warnings">
    <header><h3>{heading}</h3>
      <p>Across all backgrounds: {totals.pass} pass · {totals.close} only just pass · {totals.exempt} have no minimum</p>
    </header>
    {failures.map(pair => issue(pair, 'fails'))}
    {mostUsed && <details className="matrix-close-issues">
      <summary className="matrix-issue">
        <MatrixResultIcon result="close" />
        <div><strong>{close.length} colour {close.length === 1 ? 'pair only just passes' : 'pairs only just pass'}</strong>
          <p>{scope && `${closeInScope} on ${scope}. `}{matrixUsageCount(mostUsed) > 0
            ? `Most used: ${pairName(mostUsed)} (${matrixUsageCount(mostUsed).toLocaleString()} uses).`
            : 'A small colour change could make these fail.'}</p></div>
        <span className="matrix-close-more"><span>Show them</span><span>Hide them</span></span>
      </summary>
      <div className="matrix-close-content">{close.map(pair => issue(pair, 'close'))}</div>
    </details>}
  </section>
}

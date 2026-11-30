import { useState } from 'react'
import { matrixResult, summariseMatrix, type MatrixBackgroundGroup, type MatrixData, type MatrixMode, type MatrixPair } from '../domain/contrast-matrix.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { MatrixResultIcon } from './contrast-matrix-cells.tsx'
import { matrixTokenLabel } from './contrast-matrix-labels.ts'
import { PalettePanel } from './palette-panel.tsx'
import { tokenPath } from './token-mapping-row.tsx'

export type MatrixBackgroundView = 'problems' | 'layouts'

export function ContrastBackgrounds({ groups, views, view, columns, selected, counted, mode, data, onToggle, onView, onSelect }: {
  groups: readonly MatrixBackgroundGroup[]; views: Record<MatrixBackgroundView, readonly ColourToken[]>; view: MatrixBackgroundView | undefined
  columns: readonly ColourToken[]; selected: ColourToken | undefined; counted: readonly MatrixPair[]
  mode: MatrixMode; data: MatrixData; onToggle: (group: MatrixBackgroundGroup) => void
  onView: (view: MatrixBackgroundView) => void; onSelect: (background: ColourToken) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const total = groups.reduce((count, group) => count + group.tokens.length, 0)
  return <PalettePanel title="Backgrounds" className="matrix-backgrounds" action={<span className="setup-badge">{total}</span>}>
    {heading => <>
      {total > 0 ? <>
        <button type="button" className="onboarding-button matrix-backgrounds-picker" aria-expanded={expanded}
          aria-controls={heading + '-groups'} onClick={() => setExpanded(!expanded)}>
          Pick backgrounds · {columns.length} selected
        </button>
        <div className="matrix-backgrounds-content" id={heading + '-groups'} data-expanded={expanded}>
          <p>Pick one or more groups. The grid shows them as columns.</p>
          <ul className="matrix-background-list">{groups.map(group => {
            const selectedTokens = group.tokens.filter(token => columns.includes(token))
            const groupPairs = counted.filter(pair => group.tokens.includes(pair.background))
            const totals = summariseMatrix(groupPairs, mode)
            return <li key={group.id}>
              <button type="button" className="palette-item matrix-background-group" aria-pressed={selectedTokens.length > 0}
                aria-disabled={selectedTokens.length === columns.length && columns.length > 0} onClick={() => onToggle(group)}>
                <span className="palette-title"><strong>{group.label}</strong>
                  {totals.fails > 0 || totals.close > 0 ? <span className="setup-badge matrix-background-badge"
                    data-result={totals.fails ? 'fails' : 'close'}>{totals.fails ? `${totals.fails} fail` : `${totals.close} just`}</span> : null}</span>
                <span className="palette-detail">{group.tokens.length} {group.tokens.length === 1 ? 'background' : 'backgrounds'} · {groupPairs.length} {groupPairs.length === 1 ? 'pair' : 'pairs'}</span>
              </button>
              {selectedTokens.length > 0 && <ul className="matrix-background-tokens">{selectedTokens.map(token => {
                const results = groupPairs.filter(pair => pair.background === token).map(pair => matrixResult(pair, mode))
                const worst = results.includes('fails') ? 'fails' : results.includes('close') ? 'close' : undefined
                return <li key={token}><button type="button" className="matrix-background-token" aria-pressed={selected === token}
                  onClick={() => onSelect(token)}>
                  <span className="matrix-background-swatch" style={{ backgroundColor: data[mode][token] }} />
                  <span>{matrixTokenLabel(token)}<code>{tokenPath(token)}</code></span>
                  {worst && <><MatrixResultIcon result={worst} /><span className="sr-only">{worst === 'fails' ? 'Has failures' : 'Has close passes'}</span></>}
                </button></li>
              })}</ul>}
            </li>
          })}</ul>
          <h3>Views</h3>
          <ul className="matrix-background-list">
            {(['problems', 'layouts'] as const).map(key => <li key={key}>
              <button type="button" className="palette-item matrix-background-group" aria-pressed={view === key} disabled={!views[key].length}
                onClick={() => onView(key)}>
                <strong>{key === 'problems' ? 'With problems' : 'Used in layouts'}</strong>
                <span className="palette-detail">{key === 'problems' ? `${views[key].length} in ${mode} mode` : `${views[key].length} of ${total} backgrounds`}</span>
              </button>
            </li>)}
          </ul>
          <p>Groups follow each background’s purpose. Badges count problems in this mode.</p>
        </div>
      </> : <p>Map a background token in Light and Dark to add it here.</p>}
    </>}
  </PalettePanel>
}

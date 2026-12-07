import { useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react'
import type { ColourToken } from '../domain/foundations.ts'
import type { SemanticBindings } from '../domain/colours.ts'
import type { Project } from '../domain/project.ts'
import { buildContrastMatrix, isMatrixPair, matrixGroups, matrixModes, matrixPair, matrixResult, matrixResults, matrixVisibleRows, previewMatrixFix,
  type MatrixBackgroundGroup, type MatrixData, type MatrixFix, type MatrixGroup, type MatrixMode, type MatrixPair } from '../domain/contrast-matrix.ts'
import { ContrastPairInspector } from './contrast-pair-inspector.tsx'
import { ContrastBackgrounds, type MatrixBackgroundView } from './contrast-backgrounds.tsx'
import { MatrixCell, MatrixResultIcon, MatrixRowHeader } from './contrast-matrix-cells.tsx'
import { ContrastIssues } from './contrast-issues.tsx'
import { matrixTokenLabel } from './contrast-matrix-labels.ts'
import { readContrastPairLocation, semanticTokenHref } from './contrast-matrix-location.ts'
import { RadioButton, RadioButtonGroup } from './radio-button.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import './contrast-matrix.css'

const groups = ['text', 'icon', 'border'] as const
const modes = ['light', 'dark'] as const
const results = ['fails', 'close', 'pass', 'exempt', 'unavailable'] as const
const groupSubjects = { text: 'text', icon: 'icons', border: 'edges' }
const drawerQuery = '(width < 1440px)'
const noExclusions: readonly string[] = []

function subscribeToDrawer(change: () => void) {
  const query = window.matchMedia(drawerQuery)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

function useDrawer() {
  return useSyncExternalStore(subscribeToDrawer, () => window.matchMedia(drawerQuery).matches)
}

function matrixPreference(name: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem(`polaris.matrix.${name}`, value)
    else return localStorage.getItem(`polaris.matrix.${name}`)
  } catch { /* Preferences remain available in the current view. */ }
}

export function ContrastMatrix({ data: sourceData, bindings: sourceBindings, project, exclusions = noExclusions, pairLocation, onMap, onTogglePair }: {
  data: MatrixData; bindings: SemanticBindings; project: Project; exclusions?: readonly string[] | undefined
  pairLocation?: string | undefined
  onMap: (foreground: ColourToken, mode: MatrixMode, shade: ColourToken) => void; onTogglePair: (key: string) => void
}) {
  const [preview, setPreview] = useState<MatrixFix>()
  const { data, bindings } = useMemo(() => previewMatrixFix(sourceData, sourceBindings, preview), [sourceData, sourceBindings, preview])
  const matrix = useMemo(() => buildContrastMatrix(data, bindings, project, exclusions), [data, bindings, project, exclusions])
  const requested = readContrastPairLocation(pairLocation)
  const returnToken = requested && sourceData.reviews.has(requested.foreground) ? requested.foreground : undefined
  const tokenReturn = returnToken && { href: semanticTokenHref(returnToken), label: `Back to ${tokenPath(returnToken)}` }
  const requestedPair = requested && matrix.pairs.get(requested.key)
  const initialPair = requestedPair && isMatrixPair(requestedPair) ? requestedPair : undefined
  const [group, setGroup] = useState<MatrixGroup>(() => initialPair?.group ?? groups.find(key => matrix.foregrounds[key].length) ?? 'text')
  const [mode, setMode] = useState<MatrixMode>(initialPair && requested ? requested.mode : 'light')
  const [backgroundSelection, setBackgroundSelection] = useState<readonly ColourToken[]>(() => initialPair
    ? matrix.backgroundGroups.find(group => group.tokens.includes(initialPair.background))?.tokens ?? [initialPair.background] : [])
  const [backgroundView, setBackgroundView] = useState<MatrixBackgroundView>()
  const [groupAnnouncement, setGroupAnnouncement] = useState('')
  const [filtered, setFiltered] = useState(true)
  const [showRatios, setShowRatios] = useState(() => matrixPreference('readout') === 'ratios')
  const [technicalOpen, setTechnicalOpen] = useState(() => matrixPreference('details') === 'open')
  const [selectedKey, setSelectedKey] = useState(initialPair?.key)
  const [focusRequest, setFocusRequest] = useState(initialPair ? 1 : 0)
  const handledFocus = useRef(0)
  const heading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const previewBanner = useRef<HTMLDivElement>(null)
  const detail = useRef<HTMLDivElement>(null)
  const cellRefs = useRef(new Map<string, HTMLButtonElement>())
  const compact = useDrawer()
  const counted = [...matrix.pairs.values()].filter(isMatrixPair)
  const problems = new Set(counted.filter(pair => {
    const result = matrixResult(pair, mode)
    return result === 'fails' || result === 'close'
  }).map(pair => pair.background))
  const layouts = new Set(counted.filter(pair => pair.usage.some(use => use.href.startsWith('#layouts/'))).map(pair => pair.background))
  const views = { problems: matrix.backgrounds.filter(token => problems.has(token)), layouts: matrix.backgrounds.filter(token => layouts.has(token)) }
  const activeView = backgroundView && views[backgroundView].length ? backgroundView : undefined
  const picked = activeView ? views[activeView] : matrix.backgrounds.filter(token => backgroundSelection?.includes(token))
  const columns = picked.length ? picked : matrix.backgroundGroups[0]?.tokens ?? []
  const allRows = matrix.foregrounds[group]
  const rows = matrixVisibleRows(allRows, columns, matrix.pairs, filtered)
  const hiddenRows = columns.length ? allRows.length - rows.length : 0
  const pickedGroups = matrix.backgroundGroups.filter(group => group.tokens.some(token => columns.includes(token)))
  const scope = activeView === 'problems' ? 'backgrounds with problems' : activeView === 'layouts' ? 'backgrounds used in layouts'
    : pickedGroups.length ? pickedGroups.map(group => group.label).join(' and ') : ''
  const displayed = rows.flatMap(foreground => columns.flatMap(background => matrixPair(matrix.pairs, foreground, background) ?? []))
  const previous = selectedKey ? matrix.pairs.get(selectedKey) : undefined
  const choosePair = (pairs: MatrixPair[]) => pairs.find(pair => isMatrixPair(pair) && matrixResult(pair, mode) === 'fails')
    ?? pairs.find(pair => isMatrixPair(pair) && matrixResult(pair, mode) === 'close')
    ?? pairs.find(isMatrixPair) ?? pairs[0]
  const preferred = previous ? choosePair(displayed.filter(pair => pair.background === previous.background)) : undefined
  const selected = previous && displayed.includes(previous) ? previous : preferred ?? choosePair(displayed)
  const unavailable = counted.filter(pair => matrixResult(pair, mode) === 'unavailable').length

  useLayoutEffect(() => {
    if (preview) previewBanner.current?.focus()
  }, [preview])

  useLayoutEffect(() => {
    if (handledFocus.current === focusRequest) return
    handledFocus.current = focusRequest
    if (compact) {
      if (!dialog.current?.open) dialog.current?.showModal()
    }
    else {
      const heading = detail.current?.querySelector<HTMLElement>('[data-matrix-inspector-heading]')
      const target = focusRequest === 1 && initialPair ? heading
        : detail.current?.querySelector<HTMLElement>('[data-matrix-action]') ?? heading
      target?.focus()
    }
  }, [focusRequest, compact, initialPair])

  function inspect(pair: MatrixPair) {
    setSelectedKey(pair.key)
    setGroup(pair.group)
    if (!columns.includes(pair.background)) {
      const containing = matrix.backgroundGroups.find(group => group.tokens.includes(pair.background))
      setBackgroundView(undefined)
      setBackgroundSelection([...columns, ...(containing?.tokens ?? [pair.background])])
    }
    setFocusRequest(request => request + 1)
  }

  function toggleBackgroundGroup(backgrounds: MatrixBackgroundGroup) {
    const enabled = backgrounds.tokens.some(token => columns.includes(token))
    const next = enabled ? columns.filter(token => !backgrounds.tokens.includes(token)) : [...columns, ...backgrounds.tokens]
    if (!next.length) return
    setBackgroundSelection(next)
    setBackgroundView(undefined)
    setGroupAnnouncement(`${backgrounds.label} ${enabled ? 'off' : 'on'}, ${next.length} ${next.length === 1 ? 'column' : 'columns'}.`)
  }

  function move(event: KeyboardEvent<HTMLTableElement>) {
    const key = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pair]')?.dataset.pair
    const pair = key ? matrix.pairs.get(key) : undefined
    if (!pair) return
    let row = rows.indexOf(pair.foreground), col = columns.indexOf(pair.background)
    switch (event.key) {
      case 'ArrowDown': row++; break
      case 'ArrowUp': row--; break
      case 'ArrowLeft': col--; break
      case 'ArrowRight': col++; break
      case 'Home': col = 0; if (event.ctrlKey) row = 0; break
      case 'End': col = columns.length - 1; if (event.ctrlKey) row = rows.length - 1; break
      default: return
    }
    event.preventDefault()
    const foreground = rows[Math.max(0, Math.min(row, rows.length - 1))]
    const background = columns[Math.max(0, Math.min(col, columns.length - 1))]
    const next = foreground && background ? matrixPair(matrix.pairs, foreground, background) : undefined
    if (!next) return
    setSelectedKey(next.key)
    cellRefs.current.get(next.key)?.focus()
  }

  const close = () => dialog.current?.close()
  const inspector = selected && <ContrastPairInspector pair={selected} mode={mode} data={data} bindings={bindings} pairs={matrix.pairs}
    previewing={Boolean(preview)} technicalOpen={technicalOpen} onTechnicalOpen={open => {
      setTechnicalOpen(open)
      matrixPreference('details', open ? 'open' : 'closed')
    }} onPreview={fix => {
      setBackgroundSelection(columns)
      setBackgroundView(undefined)
      setPreview(fix)
      setMode(fix.mode)
      close()
    }}
    onTogglePair={onTogglePair} tokenReturn={tokenReturn} {...(compact ? { onClose: close } : {})} />

  return <div className="contrast-matrix">
    <ContrastBackgrounds groups={matrix.backgroundGroups} views={views} view={activeView} columns={columns}
      selected={selected?.background} counted={counted} mode={mode} data={data}
      onToggle={toggleBackgroundGroup} onView={key => {
        setBackgroundView(key)
        setGroupAnnouncement(`${key === 'problems' ? 'With problems' : 'Used in layouts'}, ${views[key].length} ${views[key].length === 1 ? 'column' : 'columns'}.`)
      }} onSelect={background => {
        const pair = choosePair(displayed.filter(pair => pair.background === background && (!filtered || isMatrixPair(pair))))
          ?? choosePair(counted.filter(pair => pair.background === background))
        if (pair) inspect(pair)
      }} />
    <section className="onboarding-panel matrix-panel" aria-labelledby={heading}>
      <header className="matrix-header">
        {tokenReturn && (compact || !inspector) && <a className="matrix-token-return" href={tokenReturn.href}>{tokenReturn.label}</a>}
        <div>
          <h2 id={heading}>Can people see the {groupSubjects[group]}{scope && ` on ${scope}`}?</h2>
          <p>Contrast is how much a colour stands out from what is behind it. {group === 'text' ? 'Text needs at least 4.5:1.'
            : group === 'icon' ? 'Icons need at least 3:1.' : 'Input edges need at least 3:1.'}</p>
        </div>
        <div className="matrix-choices">
          <RadioButtonGroup legend="Foreground" size="s">
            {groups.map(key => <RadioButton name={heading + '-foreground'} key={key} label={matrixGroups[key]}
              checked={group === key} onChange={() => setGroup(key)} />)}
          </RadioButtonGroup>
          <RadioButtonGroup legend="Mode" size="s">
            {modes.map(key => <RadioButton name={heading + '-mode'} key={key} label={matrixModes[key]}
              checked={mode === key} onChange={() => setMode(key)} />)}
          </RadioButtonGroup>
        </div>
      </header>
      <p className="sr-only" role="status">Showing {matrixModes[mode].toLowerCase()} mode {showRatios ? 'ratios' : 'results'} for {matrixGroups[group].toLowerCase()}.</p>
      <p className="sr-only" role="status">{groupAnnouncement}</p>
      {preview && <div className="matrix-preview-banner" ref={previewBanner} tabIndex={-1}>
        <p role="status"><strong>Preview</strong> · {matrixTokenLabel(preview.foreground)} mapped to {tokenPath(preview.shade)} in {matrixModes[preview.mode]}.</p>
        <button className="onboarding-button" type="button" onClick={() => setPreview(undefined)}>Cancel preview</button>
        <button className="onboarding-button" data-primary="true" type="button" onClick={() => {
          close()
          onMap(preview.foreground, preview.mode, preview.shade)
          window.location.hash = semanticTokenHref(returnToken ?? preview.foreground)
          setPreview(undefined)
        }}>Apply to draft</button>
      </div>}
      <ContrastIssues pairs={counted} mode={mode} selected={selected} group={group} columns={columns} scope={scope} onSelect={inspect} />
      <div className="matrix-filters">
        <label><input type="checkbox" checked={filtered} onChange={event => setFiltered(event.currentTarget.checked)} />
          Only colours we use together</label>
        <div className="matrix-readout"><span aria-hidden="true">Show</span><RadioButtonGroup legend="Show" size="s">
          {[false, true].map(ratios => <RadioButton key={String(ratios)} name={heading + '-readout'}
            label={ratios ? 'Ratios' : 'Results'} checked={showRatios === ratios} onChange={() => {
              setShowRatios(ratios)
              matrixPreference('readout', ratios ? 'ratios' : 'results')
            }} />)}
        </RadioButtonGroup></div>
      </div>
      <div className="matrix-legend"><span><MatrixResultIcon result="fails" />Warning: below WCAG AA</span>
        <span><MatrixResultIcon result="close" />Just: passes by under 0.5</span><span><MatrixResultIcon result="pass" />Pass</span>
        <span>— No minimum</span><span>Blank: not used together</span></div>
      {displayed.length ? <>
        <div className="matrix-grid-wrap">
          <table role="grid" aria-labelledby={heading} onKeyDown={move}
            style={{ '--matrix-columns': columns.length } as CSSProperties}>
            <thead><tr><th scope="col" className="matrix-corner">Colour ↓<br />On background →</th>
              {columns.map(token => <th scope="col" key={token} className="matrix-column" data-selected={selected?.background === token}>
                <span style={{ backgroundColor: data[mode][token] }} />
                <span>{matrixTokenLabel(token)}</span><code>{tokenPath(token).split('/').slice(1).join('/')}</code>
              </th>)}
            </tr></thead>
            <tbody>{rows.map(foreground => <tr key={foreground} data-selected={selected?.foreground === foreground}>
                <MatrixRowHeader token={foreground} />
                {columns.map(background => {
                  const pair = matrixPair(matrix.pairs, foreground, background)!
                  return <MatrixCell key={background} pair={pair} mode={mode} selected={selected?.key === pair.key}
                    foreground={data[mode][foreground]} background={data[mode][background]} filtered={filtered} showRatios={showRatios}
                    buttonRef={element => { if (element) cellRefs.current.set(pair.key, element); else cellRefs.current.delete(pair.key) }}
                    onSelect={() => { if (compact) inspect(pair); else setSelectedKey(pair.key) }} onInspect={() => inspect(pair)} />
                })}
              </tr>)}</tbody>
          </table>
        </div>
        <div className="matrix-mobile-list">
          {results.map(result => {
            const entries = displayed.filter(pair => isMatrixPair(pair) && matrixResult(pair, mode) === result)
            return entries.length > 0 && <section key={result}>
              <h3>{matrixResults[result]} · {entries.length}</h3>
              <ul>{entries.map(pair => <li key={pair.key}><button type="button" onClick={() => inspect(pair)}>
                <span>{matrixTokenLabel(pair.foreground)} on {matrixTokenLabel(pair.background)}</span>
                <code>{showRatios ? pair.ratios[mode]?.toFixed(2) ?? '—' : matrixResults[result]}</code>
              </button></li>)}</ul>
            </section>
          })}
          {!filtered && displayed.some(pair => !isMatrixPair(pair)) && <section><h3>Not used together or not allowed</h3><ul>
            {displayed.filter(pair => !isMatrixPair(pair)).map(pair => <li key={pair.key}><button type="button" onClick={() => inspect(pair)}>
              <span>{matrixTokenLabel(pair.foreground)} on {matrixTokenLabel(pair.background)}</span>
              <code>{pair.excluded ? 'Not allowed' : pair.ratios[mode]?.toFixed(2) ?? '—'}</code>
            </button></li>)}
          </ul></section>}
          {filtered && displayed.every(pair => !isMatrixPair(pair)) && <p>No declared or used pairs in this background set.</p>}
        </div>
      </> : <p className="matrix-empty">{!matrix.backgrounds.length ? 'Map background tokens in both Light and Dark to compare contrast.'
        : !allRows.length ? `Map ${matrixGroups[group].toLowerCase()} tokens in both Light and Dark to compare them against backgrounds.`
          : 'No declared or used pairs on these backgrounds.'}</p>}
      {hiddenRows > 0 && <p className="matrix-note">{hiddenRows} {hiddenRows === 1 ? 'colour is' : 'colours are'} hidden because they have no pairs on these backgrounds.
        Turn off “Only colours we use together” to show {hiddenRows === 1 ? 'it' : 'them'}.</p>}
      <p className="matrix-note">Each row is a foreground colour and each column is a background from the groups you picked. Blank cells show combinations outside the workspace’s usage and pairing rules.
        Turn off the filter to see their ratios. The matrix includes tokens mapped in both Light and Dark.
        {unavailable > 0 && ` ${unavailable} ${unavailable === 1 ? 'pair could' : 'pairs could'} not be checked.`}</p>
    </section>
    {compact ? <dialog ref={dialog} className="matrix-drawer" aria-label="Contrast pair inspector">{inspector}</dialog>
      : <div ref={detail} className="matrix-side-panel">{inspector ?? <aside className="onboarding-panel matrix-inspector"><h2>Pair inspector</h2><p>Select a pair to see its contrast in both modes.</p></aside>}</div>}
  </div>
}

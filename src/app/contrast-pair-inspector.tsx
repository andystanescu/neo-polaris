import { useId, type CSSProperties } from 'react'
import type { SemanticBindings } from '../domain/colours.ts'
import { isMatrixPair, matrixModes, matrixResult, suggestMatrixShade, type MatrixData, type MatrixFix, type MatrixMode, type MatrixPair } from '../domain/contrast-matrix.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { ContrastCell, MatrixResultIcon } from './contrast-matrix-cells.tsx'
import { matrixTokenLabel } from './contrast-matrix-labels.ts'
import { tokenPath } from './token-mapping-row.tsx'

function Criterion({ name, level, threshold, pair }: {
  name: string; level: 'AA' | 'AAA'; threshold: number; pair: MatrixPair
}) {
  const modes = ['light', 'dark'] as const
  const failing = modes.filter(mode => (pair.ratios[mode] ?? Infinity) < threshold)
  const available = modes.every(mode => pair.ratios[mode] !== undefined)
  const status = pair.exempt ? 'Exempt' : failing.length ? `below ${level} in ${failing.map(mode => `${mode} (${pair.ratios[mode]?.toFixed(2)}:1)`).join(', ')}`
    : available ? 'both modes pass' : 'mapping needed'
  return <ComplianceRow check={name} criterion={`${level} · ${threshold}:1 · ${status}`}
    result={pair.exempt ? 'pending' : failing.length ? (level === 'AAA' ? 'info' : 'warning') : available ? 'pass' : 'pending'} />
}

export function ContrastPairInspector({ pair, mode, data, bindings, pairs, previewing, technicalOpen,
  onTechnicalOpen, onPreview, onTogglePair, onClose, tokenReturn }: {
  pair: MatrixPair; mode: MatrixMode; data: MatrixData; bindings: SemanticBindings; pairs: ReadonlyMap<string, MatrixPair>
  previewing: boolean; technicalOpen: boolean; onTechnicalOpen: (open: boolean) => void; onPreview: (fix: MatrixFix) => void
  onTogglePair: (key: string) => void; onClose?: () => void
  tokenReturn?: { href: string; label: string } | undefined
}) {
  const heading = useId()
  const { excluded } = pair
  const foreground = tokenPath(pair.foreground), background = tokenPath(pair.background)
  const foregroundLabel = matrixTokenLabel(pair.foreground), backgroundLabel = matrixTokenLabel(pair.background)
  const foregroundHex = data[mode][pair.foreground], backgroundHex = data[mode][pair.background]
  const used = pair.usage.length > 0
  const sample = foregroundHex && backgroundHex ? { color: foregroundHex, backgroundColor: backgroundHex } as CSSProperties : undefined
  const failingMode = matrixResult(pair, mode) === 'fails' ? mode : mode === 'light' ? 'dark' : 'light'
  const ratio = pair.ratios[failingMode]
  const failing = isMatrixPair(pair) && ratio !== undefined && matrixResult(pair, failingMode) === 'fails'
  const fix = failing && !previewing ? suggestMatrixShade(pair, failingMode, data, bindings, pairs.values()) : undefined
  const otherUses = [...pairs.values()].filter(entry =>
    entry.foreground === pair.foreground && entry.key !== pair.key && entry.usage.length > 0)
  const backgroundRole = background.split('/').at(-1)
  const result = matrixResult(pair, mode)
  const otherMode = mode === 'light' ? 'dark' : 'light'
  const otherResult = matrixResult(pair, otherMode)
  const verdict = { fails: `Too faint in ${mode} mode`, close: `Only just passes in ${mode} mode`, pass: `Easy enough to see in ${mode} mode`,
    exempt: 'This colour has no minimum', unavailable: 'This ratio is unavailable' }[result]
  const otherVerdict = { fails: 'too faint', close: 'only just passes', pass: 'fine', exempt: 'no minimum', unavailable: 'ratio unavailable' }[otherResult]
  const replacement = used && failing ? [...pairs.values()].find(entry => !entry.excluded && entry.background === pair.background &&
    entry.group === pair.group && tokenPath(entry.foreground) === `${pair.group}/on-${backgroundRole}` &&
    (entry.ratios.light ?? 0) >= entry.threshold && (entry.ratios.dark ?? 0) >= entry.threshold) : undefined
  const firstUse = pair.usage[0]
  const sameShade = fix && [...new Set([...pairs.values()].map(entry => entry.foreground))]
    .find(token => token !== pair.foreground && bindings[token]?.[failingMode] === fix.shade)
  const currentRatio = pair.ratios[mode]
  const describeShade = (token: ColourToken, currentMode: MatrixMode) => {
    const shade = bindings[token]?.[currentMode]
    return shade && data.primitiveColours.has(shade) ? tokenPath(shade) : 'Unmapped'
  }

  return <section className="onboarding-panel matrix-inspector" aria-labelledby={heading}>
    <header>
      <div>
        {tokenReturn && <a className="matrix-token-return" href={tokenReturn.href}>{tokenReturn.label}</a>}
        <h2 id={heading} data-matrix-inspector-heading tabIndex={-1}>{foregroundLabel} on {backgroundLabel}</h2>
        <p><code>{foreground} on {background}</code></p>
      </div>
      {onClose && <button className="onboarding-button" type="button" onClick={onClose}>Close</button>}
    </header>
    <div className="matrix-verdict" data-result={isMatrixPair(pair) ? result : undefined}>
      <h3>{isMatrixPair(pair) && (result === 'fails' || result === 'close' || result === 'pass') && <MatrixResultIcon result={result} />}
        {excluded ? 'Pair marked as not allowed' : isMatrixPair(pair) ? verdict : 'These colours aren’t used together'}</h3>
      <p>{isMatrixPair(pair) && result === 'fails' && (pair.group === 'text'
        ? 'People with low vision or on a bright screen may struggle to read this text. '
        : 'People with low vision or on a bright screen may struggle to see this. ')}
        {isMatrixPair(pair) && result === 'close' && 'A small colour change could make this fail. '}
        {isMatrixPair(pair) && !pair.exempt && currentRatio !== undefined && `Needs ${pair.threshold}:1, has ${currentRatio.toFixed(2)}:1.`}
        {!isMatrixPair(pair) && 'This combination is outside the summary.'}
        {isMatrixPair(pair) && pair.exempt && 'Disabled colours and decorative dividers are exempt.'}</p>
      {isMatrixPair(pair) && <span>{matrixModes[otherMode]} mode: {otherVerdict}{pair.ratios[otherMode] !== undefined &&
        ` (${pair.ratios[otherMode].toFixed(2)}:1)`}</span>}
    </div>
    <div className="matrix-inspector-sample" style={pair.group === 'icon' ? undefined : sample}>
      {sample ? <>
        {pair.group === 'text' ? <><strong>Release notes</strong><span>Read what changed in v2.4</span></>
          : <span className="matrix-inspector-symbol">{pair.group === 'icon' ? <span className="matrix-save-sample"
            style={{ backgroundColor: backgroundHex }}>
            <span className="matrix-save-icon" style={{ color: foregroundHex }} aria-hidden="true" />
            <span style={{ color: data[mode][`colour.text.on-${backgroundRole}`] ?? foregroundHex }}>Save version</span>
          </span>
            : <span className="matrix-border-sample">Control</span>}</span>}
        <p>Drawn with the real colours, so you can judge it by eye too.</p>
      </> : <p>Map {!foregroundHex && <a href={`#foundations/colours/${encodeURIComponent(pair.foreground)}`}>{foreground}</a>}
        {!foregroundHex && !backgroundHex && ' and '}
        {!backgroundHex && <a href={`#foundations/colours/${encodeURIComponent(pair.background)}`}>{background}</a>} to preview this pair.</p>}
    </div>
    {(failing || excluded || (pair.declared && !used)) && !previewing && <div className="matrix-fix-options">
      <h3>{failing ? 'How to fix' : 'Pair rules'}</h3>
      {replacement && firstUse ? <>
        <div className="matrix-fix-option" data-suggested="true">
          <span>Suggested</span><strong>Use a different token here</strong>
          <p>{tokenPath(replacement.foreground)} gives {replacement.ratios[failingMode]?.toFixed(2)}:1 here. Change it only where the pair is used.</p>
          <a className="onboarding-button" data-matrix-action
            href={firstUse.href.startsWith('#components/') ? `${firstUse.href}/configure` : firstUse.href}>{`Open ${firstUse.name} in the editor`}</a>
        </div>
        <div className="matrix-fix-option"><strong>Keep {foregroundLabel.toLowerCase()} in other places</strong>
          <p>Changing the token itself would also change the other pairs that use it.</p></div>
      </> : fix ? <div className="matrix-fix-option" data-suggested="true">
        <span>Suggested</span><strong>Use a different shade</strong>
        <p>Map {foreground} to {tokenPath(fix.shade)} in {matrixModes[failingMode]}. It gives {fix.ratio.toFixed(2)}:1 here and keeps currently passing pairs above their thresholds.
          {sameShade && ` ${matrixTokenLabel(sameShade)} would use the same shade.`}</p>
        <button className="onboarding-button" data-matrix-action type="button"
          onClick={() => onPreview({ foreground: pair.foreground, mode: failingMode, shade: fix.shade })}>Preview this fix</button>
      </div> : failing && !excluded && <p>No primitive shade meets the threshold here while preserving this token’s currently passing pairs.</p>}
      {(excluded || (pair.declared && !used)) && <div className="matrix-fix-option">
        <strong>{excluded ? 'Bring this pair back' : `Keep ${foregroundLabel.toLowerCase()} off ${backgroundLabel}`}</strong>
        <p>{excluded ? 'Include this combination in contrast checks again.' : 'Keep the current colour and warn when this pair is used in a component.'}</p>
        <button className="onboarding-button matrix-exclude" data-matrix-action type="button"
          onClick={() => onTogglePair(pair.key)}>{excluded ? 'Allow this pair' : 'Don’t allow this pair'}</button>
      </div>}
    </div>}
    <div>
      <h3>Where it is used</h3>
      {used ? <ul className="matrix-usage">{pair.usage.map(use => <li key={use.href}>
        <a href={use.href}>{use.name}</a> · {use.count.toLocaleString()} {use.count === 1 ? 'use' : 'uses'}
      </li>)}</ul> : <p>No uses of this pair in the workspace.
        {otherUses.length > 0 && ` ${foregroundLabel} is used on ${otherUses.map(entry => matrixTokenLabel(entry.background)).join(', ')}.`}
      </p>}
    </div>
    {!excluded && <details className="matrix-technical" open={technicalOpen} onToggle={event => onTechnicalOpen(event.currentTarget.open)}>
      <summary><strong>Technical details</strong><span>Ratios, WCAG</span></summary>
    <div className="matrix-inspector-ratios">
      {(['light', 'dark'] as const).map(currentMode => <ContrastCell key={currentMode} label={matrixModes[currentMode]}
        ratio={pair.ratios[currentMode]} result={matrixResult(pair, currentMode)}
        note={pair.exempt ? 'Exempt' : `${pair.threshold}:1 needed`} selected={currentMode === mode} />)}
    </div>
    <div>
      <h3>Checks</h3>
      <ul className="matrix-criteria">
        {pair.group === 'text' ? <>
          <Criterion name="1.4.3 Contrast (minimum)" level="AA" threshold={4.5} pair={pair} />
          <Criterion name="1.4.3 Large text" level="AA" threshold={3} pair={pair} />
          <Criterion name="1.4.6 Contrast (enhanced)" level="AAA" threshold={7} pair={pair} />
        </> : <Criterion name="1.4.11 Non-text contrast" level="AA" threshold={3} pair={pair} />}
      </ul>
    </div>
    <div>
      <h3>Resolved shades</h3>
      <dl className="matrix-shades">
        {(['light', 'dark'] as const).map(currentMode => <div key={currentMode}>
          <dt>{matrixModes[currentMode]}</dt>
          <dd><code>{describeShade(pair.foreground, currentMode)} on {describeShade(pair.background, currentMode)}</code></dd>
        </div>)}
      </dl>
    </div>
    </details>}
  </section>
}

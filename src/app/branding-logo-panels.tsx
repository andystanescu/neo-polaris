import { useId, useState } from 'react'
import { brandLogo, logoColourReview, logoModes, logoPaints, resolvedLogoPaints, suggestLogoToken,
  type Branding, type LogoAsset, type LogoMatch, type LogoMode, type LogoTokens } from '../domain/branding.ts'
import { foundationTokenLabel } from '../domain/catalogue.ts'
import { logoFileTypes } from './branding-assets.ts'
import { FileUpload } from './file-upload.tsx'
import { NumberInput, SelectControl, TextInput } from './form-fields.tsx'
import { LogoArtwork } from './logo-artwork.tsx'
import { SegmentedControl } from './segmented-control.tsx'
import check from './assets/icon-check-circle.svg'
import warning from './assets/icon-alert-triangle.svg'
import removeIcon from './assets/icon-x.svg'

export type LogoSlot = 'full' | 'small'
const slots = [
  { id: 'full', label: 'Full logo', description: 'Your mark and name together. Use it where there’s room for the name, such as a sidebar or sign-in page.' },
  { id: 'small', label: 'Small logo / favicon', description: 'Use a square mark for browser tabs and compact navigation. Keep it simple at 16 px.' },
] as const
const filters = [{ value: 'both', label: 'Both files' }, { value: 'full', label: 'Full logo' }, { value: 'small', label: 'Small logo' }] as const
const steps = [
  ['Upload both SVG files', 'Upload a full logo and a square small logo.'],
  ['We find the colours', 'Polaris reads fills, strokes and gradient stops.'],
  ['Match them to tokens', 'Exact matches are applied. Review close matches, choose a token or keep the original colour.'],
  ['Check light and dark', 'See both modes and where your logos appear.'],
  ['Save version', 'Publish from History to make that version available to export.'],
]

const tokenLabel = (token: string) => foundationTokenLabel('colours', token)
const statusText = (hex: string, branding: Branding, tokens: LogoTokens) => {
  const match = branding.matches?.[hex]
  if (match === 'fixed') return 'Fixed colour'
  if (match) return tokens[match.token] ? match.automatic ? 'Exact match' : 'Matched' : 'Token unavailable'
  return suggestLogoToken(hex, tokens) ? 'Close match' : 'No match'
}

function Badge({ children, tone = 'neutral' }: { children: string; tone?: 'neutral' | 'success' | 'warning' }) {
  return <span className="branding-badge" data-tone={tone}>{children}</span>
}

function Swatch({ colour, mode }: { colour: string; mode?: LogoMode }) {
  return <span className="branding-swatch-frame" data-mode={mode} title={colour}>
    <span className="branding-swatch" style={{ backgroundColor: colour }} />
  </span>
}

function LogoTile({ branding, tokens, slot, mode, width, alt }: {
  branding: Branding; tokens: LogoTokens; slot: LogoSlot; mode: LogoMode; width?: number | null; alt: string
}) {
  const asset = slot === 'small' ? branding.small : brandLogo(branding, mode)
  return asset ? <LogoArtwork asset={asset} alt={alt} width={width ?? (slot === 'small' ? 16 : undefined)}
    colours={resolvedLogoPaints(branding, tokens, mode)} /> : <span className="branding-preview-empty">No logo yet</span>
}

export function BrandingLogoPanels({ branding, tokens, name, mode, onEdit, onUpload, onRemove, onDownload,
  onPad, padBusy, paddingError, faviconDownload }: {
  branding: Branding; tokens: LogoTokens; name: string; mode: LogoMode
  onEdit: (change: Partial<Branding>) => void
  onUpload: (slot: LogoSlot, files: readonly File[], signal: AbortSignal) => Promise<void>
  onRemove: (slot: LogoSlot) => void; onDownload: (asset: LogoAsset) => void; onPad: () => void
  padBusy: boolean; paddingError: string
  faviconDownload: { available: boolean; busy: boolean; onDownload: () => void }
}) {
  const id = useId()
  const [filter, setFilter] = useState<(typeof filters)[number]['value']>('both')
  const allPaints = Array.from(logoPaints(branding))
  const count = Number(Boolean(branding.artwork.light)) + Number(Boolean(branding.small))
  const undecided = allPaints.filter(([hex]) => {
    const match = branding.matches?.[hex]
    return !match || (match !== 'fixed' && !tokens[match.token])
  })
  const lowContrast = allPaints.flatMap(([hex]) => {
    const swatch = logoColourReview(hex, branding, tokens)
    return logoModes.flatMap(({ id: mode, label }) => {
      const ratio = mode === 'light' ? swatch.lightRatio : swatch.darkRatio
      return ratio !== undefined && ratio < 3 ? [`${hex} · ${label} ${ratio.toFixed(1)}:1`] : []
    })
  })
  const alt = branding.alt.trim() || branding.name.trim() || name
  function decide(hex: string, match: LogoMatch | undefined) {
    const matches = { ...branding.matches }
    if (match) matches[hex] = match
    else delete matches[hex]
    onEdit({ matches })
  }
  return <div className="branding-layout">
    <section className="onboarding-panel branding-editor" aria-labelledby={id + '-logos'}>
      <div className="branding-panel-heading"><h2 id={id + '-logos'}>Your logos</h2>
        <Badge tone={count === 2 ? 'success' : 'neutral'}>{count + ' of 2 uploaded'}</Badge></div>
      {slots.map(slot => {
        const asset = slot.id === 'small' ? branding.small : branding.artwork.light
        const analysis = asset?.analysis
        const nonSquare = slot.id === 'small' && asset && asset.width !== asset.height
        const tooMany = slot.id === 'small' && Object.keys(analysis?.paints ?? {}).length > 4
        const fileWarning = Boolean(nonSquare || tooMany || analysis?.text || slot.id === 'small' && analysis?.thinStroke)
        return <section className="branding-logo-card" key={slot.id} aria-labelledby={id + '-' + slot.id}>
          <header><h3 id={id + '-' + slot.id}>{slot.label}</h3><p>{slot.description}</p></header>
          {asset && <>
            <div className="branding-modes">{logoModes.map(({ id: mode, label }) => <figure key={mode}>
              <div className="branding-surface" data-mode={mode}>
                {slot.id === 'small' ? <div className="branding-mark-scales">{[48, 32, 16].map(width => <div key={width}>
                  <LogoTile {...{ branding, tokens, mode }} slot="small" width={width} alt="" /><span>{width} px</span>
                </div>)}</div>
                  : <div className="branding-clear-space" style={{ padding: branding.clearSpace ?? 0 }}>
                    <LogoTile {...{ branding, tokens, mode, alt }} slot="full" width={branding.width} />
                  </div>}
              </div>
              <figcaption>{label}</figcaption>
            </figure>)}</div>
            <div className="branding-file">
              <span className="branding-file-extension">{asset.filename.split('.').pop()?.toUpperCase().slice(0, 4)}</span>
              <div><strong title={asset.filename}>{asset.filename}</strong><small>{[
                analysis ? Math.max(1, Math.round(analysis.bytes / 1024)) + ' KB' : undefined,
                asset.width + ' × ' + asset.height, analysis && Object.keys(analysis.paints).length + ' colours',
              ].filter(Boolean).join(' · ')}</small></div>
              <img src={fileWarning ? warning : check} alt={fileWarning ? 'Needs review' : 'Uploaded'} width={16} height={16} />
              <button className="branding-file-remove" type="button" onClick={() => onRemove(slot.id)} aria-label={'Remove ' + asset.filename}>
                <span style={{ maskImage: `url("${removeIcon}")` }} aria-hidden="true" />
              </button>
            </div>
            {fileWarning && <div className="branding-review" role="status">
              {nonSquare && <><strong>The small logo isn’t square</strong><p>Centre the artwork on a square canvas to preserve its proportions.</p>
                {analysis && <button className="onboarding-button" type="button" disabled={padBusy} onClick={onPad}>Make it square</button>}</>}
              {paddingError && slot.id === 'small' && <p>{paddingError}</p>}
              {analysis?.text && <p><strong>Text layers</strong> may depend on a font. Outline them before exporting for a consistent rendering.</p>}
              {slot.id === 'small' && analysis?.thinStroke && <p>Some strokes may be thinner than 1 px at the 16 px size.</p>}
              {tooMany && <p>More than four colours may be hard to distinguish in a small mark.</p>}
            </div>}
          </>}
          <div className="branding-file-actions">
            <FileUpload accept={logoFileTypes} multiple={false} replacement={Boolean(asset)} title={`Drop your ${slot.id} logo here`}
              helper={slot.id === 'small' ? 'SVG only, square, up to 1 MB. Use the mark on its own.' : 'SVG only, up to 1 MB. Wide logos fit best.'}
              onFiles={(files, signal) => onUpload(slot.id, files, signal)} />
            {asset && <button type="button" className="onboarding-button" data-tertiary="true" onClick={() => onDownload(asset)}>
              {asset.filename.toLowerCase().endsWith('.svg') ? 'Download SVG' : 'Download original'}</button>}
            {slot.id === 'small' && (asset || faviconDownload.available) && <button type="button" className="onboarding-button" data-tertiary="true"
              disabled={!faviconDownload.available || faviconDownload.busy} aria-describedby={id + '-favicon-description'} onClick={faviconDownload.onDownload}>
              {faviconDownload.busy ? 'Preparing favicon files…' : 'Download favicon files'}
            </button>}
          </div>
          {slot.id === 'small' && (asset || faviconDownload.available) && <p className="branding-note" id={id + '-favicon-description'}>
            {faviconDownload.available ? 'Downloads light and dark SVG, PNG and ICO files from the published small logo.' : 'Publish the small logo to download favicon files.'}
          </p>}
        </section>
      })}
      <p className="branding-note">{count ? 'Previews use your colour decisions for each mode.' : 'The full logo contains your name. The small logo is the mark on its own.'}</p>
      {(count > 0 || branding.artwork.dark) && <section className="branding-attributes" aria-labelledby={id + '-attributes'}>
        <h2 id={id + '-attributes'}>Logo attributes</h2>
        <TextInput label="Logo name" value={branding.name} error={undefined} onChange={event => onEdit({ name: event.currentTarget.value })} />
        <TextInput label="Alternative text" value={branding.alt} error={undefined} helper={`Defaults to the workspace name, ${name}.`}
          onChange={event => onEdit({ alt: event.currentTarget.value })} />
        <div className="branding-modes">
          <NumberInput label="Display width" value={branding.width ?? ''} unit="px" min={1} error={undefined} onValueChange={width => onEdit({ width: width ?? null })} />
          <NumberInput label="Clear space" value={branding.clearSpace ?? ''} unit="px" min={0} error={undefined} onValueChange={space => onEdit({ clearSpace: space ?? null })} />
        </div>
        {branding.artwork.dark && <p className="branding-legacy">Existing dark artwork is still used in dark mode.
          <button className="onboarding-button" type="button" onClick={() => {
            const artwork = { ...branding.artwork }
            delete artwork.dark
            onEdit({ artwork })
          }}>Use the full logo in both modes</button></p>}
      </section>}
    </section>
    <aside className="onboarding-panel branding-preview" aria-labelledby={id + '-colours'}>
      <div className="branding-panel-heading"><h2 id={id + '-colours'}>Colours in your logos</h2>
        <Badge tone={undecided.length ? 'warning' : allPaints.length ? 'success' : 'neutral'}>
          {undecided.length ? undecided.length + ' to check' : allPaints.length ? allPaints.length + ' colours · all decided' : 'Nothing yet'}
        </Badge></div>
      {count || allPaints.length ? <>
        <p className="branding-note">Match SVG colours to published Polaris tokens or keep them fixed. Matched colours follow light and dark mode.</p>
        {Boolean(undecided.length) && <section className="branding-review" aria-label="Colours to check">
          <h3>{undecided.length} {undecided.length === 1 ? 'colour' : 'colours'} to check</h3>
          <p>You can save these colours as they are and make a decision later.</p>
          {undecided.map(([hex]) => {
            const suggested = suggestLogoToken(hex, tokens)
            return <div className="branding-review-item" key={hex}>
              <strong>{hex} {suggested ? 'is close to ' + tokenLabel(suggested.token) : 'needs a colour decision'}</strong>
              <div className="branding-file-actions">
                {suggested && <button className="onboarding-button" type="button" onClick={() => decide(hex, { token: suggested.token })}>
                  Use {tokenLabel(suggested.token)}</button>}
                <button className="onboarding-button" type="button" data-tertiary={Boolean(suggested)} onClick={() => decide(hex, 'fixed')}>Keep as fixed</button>
              </div>
            </div>
          })}
        </section>}
        <SegmentedControl label="Show colours of" showLabel={false} options={filters} value={filter} onChange={setFilter} />
        <div className="branding-colour-rows">
          <div className="branding-colour-labels" aria-hidden="true"><span>Colour in the file</span><span>Polaris token</span><span>Light / dark</span></div>
          {logoPaints(branding, filter).size ? Array.from(logoPaints(branding, filter), ([hex, uses]) => {
            const { match, mapped, light, dark } = logoColourReview(hex, branding, tokens)
            const text = statusText(hex, branding, tokens)
            return <div className="branding-colour-row" key={hex}>
              <div className="branding-colour-source"><Swatch colour={hex} /><span><code>{hex}</code>
                <small>{uses} {uses === 1 ? 'declaration' : 'declarations'}</small></span>
                <Badge tone={mapped ? 'success' : match === 'fixed' ? 'neutral' : 'warning'}>{text}</Badge></div>
              <SelectControl density="small" aria-label={`Token for ${hex}, ${text}`}
                value={match === 'fixed' ? 'fixed' : mapped && match ? match.token : ''} onChange={event => {
                  const value = event.currentTarget.value
                  decide(hex, value === 'fixed' ? 'fixed' : value ? { token: value } : undefined)
                }}>
                <option value="">Choose a token</option>
                <option value="fixed">Fixed · {hex}</option>
                {[true, false].map(semantic => <optgroup key={String(semantic)} label={semantic ? 'Semantic tokens' : 'Primitive colours'}>
                  {Object.entries(tokens).filter(([, token]) => token.semantic === semantic).map(([token, value]) => (
                    <option key={token} value={token}>{tokenLabel(token)} · {value.light}</option>
                  ))}
                </optgroup>)}
              </SelectControl>
              <div className="branding-mode-swatches" aria-label={`Light ${light}, dark ${dark}`}>
                <Swatch colour={light} mode="light" /><Swatch colour={dark} mode="dark" />
              </div>
            </div>
          }) : <p className="branding-note">No SVG colours found in this selection.</p>}
        </div>
        <section className="branding-placements" aria-label="Example placements">
          <h3>Example placements</h3>
          <div>
            <figure><div className="branding-surface" data-mode="dark"><LogoTile {...{ branding, tokens }} slot="full" mode="dark" alt="" /></div>
              <figcaption>Sidebar with a dark background.</figcaption></figure>
            <figure><div className="branding-surface" data-mode={mode}><LogoTile {...{ branding, tokens, mode }} slot="full" alt="" /></div>
              <figcaption>Sign-in page in {mode} mode.</figcaption></figure>
            <figure><div className="branding-surface" data-mode={mode}><span className="branding-browser-tab">
              {branding.small && <LogoTile {...{ branding, tokens, mode }} slot="small" alt="" />}<span>{branding.name || name}</span>
            </span></div><figcaption>Browser tab with the small logo at 16 px.</figcaption></figure>
          </div>
        </section>
        <p className="branding-note">Logo contrast is advisory. It never blocks saving or publishing.</p>
        {Boolean(lowContrast.length) && <p className="branding-contrast" role="status">Hard to see on these preview backgrounds: {lowContrast.join(' · ')}</p>}
      </> : <>
        <p className="branding-note">Once you upload a logo, its colours will show up here.</p>
        <ol className="branding-steps">{steps.map(([label, detail]) => <li key={label}><strong>{label}</strong><span>{detail}</span></li>)}</ol>
      </>}
    </aside>
  </div>
}

import { paletteTokens, type Colours, type Palette, type SemanticBindings, type Shade } from '../domain/colours.ts'
import type { Project } from '../domain/project.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { semanticPrimitiveUsage, summariseBackgroundContrast, type BackgroundContrastCheck } from '../domain/semantic-colour-groups.ts'
import layers from './assets/icon-layers.svg'
import check from './assets/icon-check-circle.svg'
import { ComplianceRow } from './compliance-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import { TokenRow } from './token-row.tsx'
import { BackgroundContrastSummary } from './background-contrast-summary.tsx'

function shadeValue(shade: ColourToken | undefined) {
  return shade ? shade.slice(shade.lastIndexOf('.') + 1) : <><span aria-hidden="true">—</span><span className="sr-only">not from this palette</span></>
}

export function PaletteContext({ palette, shade, colours, project, bindings, semanticTokens, backgroundChecks }: {
  palette: Palette | undefined; shade: Shade; colours: Colours; project: Project
  bindings: SemanticBindings; semanticTokens: readonly ColourToken[]
  backgroundChecks: readonly BackgroundContrastCheck[]
}) {
  const usage = new Map<string, Set<ColourToken>>()
  const tokens = palette ? paletteTokens(palette.id) : new Set<ColourToken>()
  const semantic = new Set(semanticTokens)
  const existingShades = new Set([...tokens].filter(token => colours[token] !== undefined && !semantic.has(token)))
  if (palette) {
    for (const version of Object.values(project.versions)) {
      if (!version) continue
      for (const property of Object.values(version.properties)) {
        if (property.kind !== 'colours' || !existingShades.has(property.token)) continue
        const references = usage.get(version.entityId) ?? new Set<ColourToken>()
        references.add(property.token)
        usage.set(version.entityId, references)
      }
    }
  }
  const selectedShade: ColourToken | undefined = palette ? `colour.${palette.id}.${shade}` : undefined
  const semanticUsage = semanticPrimitiveUsage(existingShades, semantic, bindings)
  const contrast = summariseBackgroundContrast(backgroundChecks.filter(({ foregroundShade, backgroundShade }) =>
    (foregroundShade && tokens.has(foregroundShade)) || (backgroundShade && tokens.has(backgroundShade))))
  return <aside className="palette-context" aria-label="Palette usage and contrast">
    <section className="onboarding-panel">
      <h2><img src={layers} width="20" height="20" alt="" />Used by</h2>
      {palette ? <>
        <p className="shade-note palette-usage-description">{semanticUsage.length} semantic {semanticUsage.length === 1 ? 'token uses' : 'tokens use'} this palette. Shades are shown as light · dark.</p>
        {semanticUsage.length > 0 && <ul className="token-row-list">{semanticUsage.map(({ token, light, dark }) => {
          const lightSelected = light === selectedShade, darkSelected = dark === selectedShade
          const lightValue = shadeValue(light), darkValue = shadeValue(dark)
          return <TokenRow key={token} name={tokenPath(token)} href={'#foundations/colours/' + encodeURIComponent(token)}
            colour={selectedShade && (lightSelected || darkSelected) ? colours[selectedShade] : (light && colours[light]) ?? (dark && colours[dark])}
            highlighted={lightSelected || darkSelected}
            value={<>
              <span className="sr-only">Light shade </span>{lightSelected ? <strong>{lightValue}<span className="sr-only"> selected</span></strong> : lightValue}
              <span aria-hidden="true"> · </span><span className="sr-only">. Dark shade </span>
              {darkSelected ? <strong>{darkValue}<span className="sr-only"> selected</span></strong> : darkValue}
            </>} />
        })}</ul>}
      </> : <p className="shade-note">Linked tokens and components will appear here.</p>}
      {usage.size > 0 && <><h3>Palette references</h3><ul>{[...usage].map(([id, references]) => <li key={id}>
        <strong>{project.entities[id]?.name ?? id}</strong>
        <ul className="token-row-list">{[...references].map(token => <TokenRow key={token} name={tokenPath(token)}
          colour={colours[token]} value={colours[token]?.toUpperCase() ?? '—'} highlighted={token === selectedShade} />)}</ul>
      </li>)}</ul></>}
    </section>
    <section className="onboarding-panel">
      <h2><img src={check} width="18" height="18" alt="" />Contrast checks</h2>
      {contrast.failures.length > 0 && <ul>{contrast.failures.map(({ foreground, background, mode, ratio, threshold }) =>
        <ComplianceRow key={`${foreground}/${background}/${mode}`} check={`${tokenPath(foreground)} on ${tokenPath(background)} · ${mode === 'light' ? 'Light' : 'Dark'}`}
          criterion={`Needs ${threshold}:1`} result="warning" value={`${ratio.toFixed(2)}:1`}
          href={'#foundations/colours/' + encodeURIComponent(foreground)} />)}</ul>}
      {palette ? <BackgroundContrastSummary summary={contrast} />
        : <p className="shade-note">Add a palette to see its semantic contrast checks.</p>}
    </section>
  </aside>
}

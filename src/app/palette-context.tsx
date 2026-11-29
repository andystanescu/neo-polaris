import { contrastRatio, paletteTokens, shadeContrastRating, type Colours, type Palette, type SemanticBindings, type Shade } from '../domain/colours.ts'
import type { Project } from '../domain/project.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { semanticPrimitiveUsage } from '../domain/semantic-colour-groups.ts'
import layers from './assets/icon-layers.svg'
import check from './assets/icon-check-circle.svg'
import { ComplianceRow } from './compliance-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'
import { TokenRow } from './token-row.tsx'

const contrastChecks = [
  { check: '500 on white', background: '#FFFFFF' },
  { check: '500 on navy 900', background: '#14213A' },
]

function shadeValue(shade: ColourToken | undefined, paletteShades: ReadonlySet<ColourToken>) {
  if (!shade) return '—'
  return paletteShades.has(shade) ? shade.slice(shade.lastIndexOf('.') + 1) : tokenPath(shade).replace(/\/(\d+)$/, ' $1')
}

export function PaletteContext({ palette, shade, colours, project, bindings, semanticTokens }: {
  palette: Palette | undefined; shade: Shade; colours: Colours; project: Project
  bindings: SemanticBindings; semanticTokens: readonly ColourToken[]
}) {
  const usage = new Map<string, Set<ColourToken>>()
  const tokens = palette ? paletteTokens(palette.id) : new Set<ColourToken>()
  if (palette) {
    for (const version of Object.values(project.versions)) {
      if (!version) continue
      for (const property of Object.values(version.properties)) {
        if (property.kind !== 'colours' || !tokens.has(property.token)) continue
        const references = usage.get(version.entityId) ?? new Set<ColourToken>()
        references.add(property.token)
        usage.set(version.entityId, references)
      }
    }
  }
  const base = palette?.shades[500]
  const selectedShade = palette ? `colour.${palette.id}.${shade}` : undefined
  const semanticUsage = palette ? semanticPrimitiveUsage(tokens, semanticTokens, bindings) : []
  return <aside className="palette-context" aria-label="Palette usage and contrast">
    <section className="onboarding-panel">
      <h2><img src={layers} width="20" height="20" alt="" />Used by</h2>
      {palette ? <>
        <p className="shade-note palette-usage-description">{semanticUsage.length} semantic {semanticUsage.length === 1 ? 'token' : 'tokens'}, shown as light · dark shade.</p>
        {semanticUsage.length > 0 && <ul className="token-row-list">{semanticUsage.map(({ token, light, dark }) => {
          const lightSelected = light === selectedShade, darkSelected = dark === selectedShade
          const lightValue = shadeValue(light, tokens), darkValue = shadeValue(dark, tokens)
          return <TokenRow key={token} name={tokenPath(token)} href={'#foundations/colours/' + encodeURIComponent(token)}
            colour={(light && colours[light]) ?? (dark && colours[dark])} highlighted={lightSelected || darkSelected}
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
      {base ? <ul>{contrastChecks.map(({ check, background }) => {
        const ratio = contrastRatio(base, background)
        if (ratio === undefined) return <ComplianceRow key={check} check={check} result="pending" criterion="Unavailable" value="—" />
        const rating = shadeContrastRating(ratio)
        return <ComplianceRow key={check} check={check} criterion={rating} value={`${ratio.toFixed(2)}:1`}
          result={rating === 'AA' ? 'pass' : rating === 'Large' ? 'warning' : 'fail'} />
      })}</ul> : <p className="shade-note">{palette ? 'Set the base colour to check its contrast.'
        : 'Add a palette to see its base colour contrast.'}</p>}
    </section>
  </aside>
}

import { contrastRatio, paletteTokens, shadeContrastRating, type Palette, type SemanticBindings, type Shade } from '../domain/colours.ts'
import type { Project } from '../domain/project.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { semanticShadeUsage } from '../domain/semantic-colour-groups.ts'
import layers from './assets/icon-layers.svg'
import check from './assets/icon-check-circle.svg'
import { ComplianceRow } from './compliance-row.tsx'
import { tokenPath } from './token-mapping-row.tsx'

const contrastChecks = [
  { check: '500 on white', background: '#FFFFFF' },
  { check: '500 on navy 900', background: '#14213A' },
]

export function PaletteContext({ palette, shade, project, bindings, semanticTokens }: {
  palette: Palette | undefined; shade: Shade; project: Project; bindings: SemanticBindings; semanticTokens: readonly ColourToken[]
}) {
  const usage = new Map<string, Set<ColourToken>>()
  if (palette) {
    const tokens = paletteTokens(palette.id)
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
  const semanticUsage = palette ? semanticShadeUsage(`colour.${palette.id}.${shade}`, semanticTokens, bindings) : []
  return <aside className="palette-context" aria-label="Palette usage and contrast">
    <section className="onboarding-panel">
      <h2><img src={layers} width="18" height="18" alt="" />Used by</h2>
      {palette ? <div className="palette-shade-usage">
        <h3>Semantic tokens using shade {shade}</h3>
        {semanticUsage.length ? <ul>{semanticUsage.map(({ token, modes }) => <li key={token}>
          <a href={'#foundations/colours/' + encodeURIComponent(token)}><code>{tokenPath(token)}</code></a>
          <span className="shade-note">{modes.length === 2 ? 'Light and Dark' : modes[0] === 'light' ? 'Light' : 'Dark'}</span>
        </li>)}</ul> : <p className="shade-note">No semantic tokens use this shade.</p>}
      </div> : <p className="shade-note">Linked tokens and components will appear here.</p>}
      {usage.size > 0 && <><h3>Palette references</h3><ul>{[...usage].map(([id, references]) => <li key={id}>
        <strong>{project.entities[id]?.name ?? id}</strong>
        {[...references].map(token => <code key={token}>{token}</code>)}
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

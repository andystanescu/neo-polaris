import type { Palette } from '../domain/colours.ts'
import { paletteTokens } from '../domain/colours.ts'
import type { Project } from '../domain/project.ts'
import type { ColourToken } from '../domain/foundations.ts'
import layers from './assets/icon-layers.svg'
import check from './assets/icon-check-circle.svg'
import { ShadeContrast } from './shade-row.tsx'

export function PaletteContext({ palette, project }: { palette: Palette | undefined; project: Project }) {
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
  return <aside className="palette-context" aria-label="Palette usage and contrast">
    <section className="onboarding-panel">
      <h2><img src={layers} width="18" height="18" alt="" />Used by</h2>
      {usage.size ? <ul>{[...usage].map(([id, references]) => <li key={id}>
        <strong>{project.entities[id]?.name ?? id}</strong>
        {[...references].map(token => <code key={token}>{token}</code>)}
      </li>)}</ul> : <p className="shade-note">{palette ? 'No linked tokens or components use this palette yet.'
        : 'Linked tokens and components will appear here.'}</p>}
    </section>
    <section className="onboarding-panel">
      <h2><img src={check} width="18" height="18" alt="" />Contrast checks</h2>
      {base ? <ul>
        <li><strong>500 on white</strong><ShadeContrast hex={base} background="#FFFFFF" /></li>
        <li><strong>500 on navy 900</strong><ShadeContrast hex={base} background="#14213A" /></li>
      </ul> : <p className="shade-note">{palette ? 'Set the base colour to check its contrast.'
        : 'Add a palette to see its base colour contrast.'}</p>}
    </section>
  </aside>
}

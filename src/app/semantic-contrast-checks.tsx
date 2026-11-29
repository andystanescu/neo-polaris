import type { Project } from '../domain/project.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { resolveSemanticColours, type Colours, type SemanticBindings } from '../domain/colours.ts'
import { ShadeContrast } from './shade-row.tsx'

export function SemanticContrastChecks({ project, colours, bindings }: {
  project: Project; colours: Colours; bindings: SemanticBindings
}) {
  const pairs = new Map<string, { foreground: ColourToken; background: ColourToken; users: Set<string> }>()
  for (const version of Object.values(project.versions)) {
    if (version?.kind !== 'component') continue
    const foreground = version.properties[version.structure.styles.color ?? '']
    const background = version.properties[version.structure.styles.backgroundColor ?? '']
    if (foreground?.kind !== 'colours' || background?.kind !== 'colours') continue
    const key = JSON.stringify([foreground.token, background.token])
    const pair = pairs.get(key) ?? { foreground: foreground.token, background: background.token, users: new Set<string>() }
    pair.users.add(project.entities[version.entityId]?.name ?? version.entityId)
    pairs.set(key, pair)
  }

  const modes = { light: resolveSemanticColours(colours, bindings), dark: resolveSemanticColours(colours, bindings, 'dark') }
  if (!pairs.size) return <p>No component text and background token pairs to check yet.</p>
  return <div className="colour-table-wrap"><table aria-label="Component text contrast checks">
    <thead><tr><th scope="col">Used by</th><th scope="col">Token pair</th><th scope="col">Light</th><th scope="col">Dark</th></tr></thead>
    <tbody>{[...pairs].map(([key, pair]) => <tr key={key}><th scope="row">{[...pair.users].join(', ')}</th>
      <td>{pair.foreground} on {pair.background}</td>
      {(['light','dark'] as const).map(mode => {
        const foreground = modes[mode][pair.foreground], background = modes[mode][pair.background]
        return <td key={mode}>{background ? <ShadeContrast hex={foreground} background={background} /> : '—'}</td>
      })}
    </tr>)}</tbody>
  </table></div>
}

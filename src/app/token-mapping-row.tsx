import type { ColourToken } from '../domain/foundations.ts'
import type { SemanticTokenReview } from '../domain/semantic-colour-groups.ts'

export function tokenPath(token: ColourToken) {
  return token.slice('colour.'.length).replaceAll('.', '/')
}

type Mapping = { shade: ColourToken | undefined; colour: string | undefined }

function mappingLabel({ shade, colour }: Mapping) {
  return colour ? shade ? tokenPath(shade) : colour.toUpperCase() : 'Unmapped'
}

function MappingCell({ mode, mapping }: { mode: 'Light' | 'Dark'; mapping: Mapping }) {
  const label = mappingLabel(mapping)
  const shadeSeparator = label.lastIndexOf('/')
  return <div role="gridcell" className="token-mapping-value">
    <span className="token-mapping-mode" aria-hidden="true">{mode}</span>
    <span className="shade-chip" data-missing={!mapping.colour} style={{ backgroundColor: mapping.colour }} aria-hidden="true" />
    <code title={label}>{shadeSeparator < 0 ? label : <>
      <span>{label.slice(0, shadeSeparator)}</span>{label.slice(shadeSeparator)}
    </>}</code>
  </div>
}

function contrastLabel({ exempt, unmapped, ratios, threshold }: SemanticTokenReview) {
  if (unmapped) return { tone: 'warning', label: 'Unmapped' }
  if (exempt) return { tone: 'neutral', label: 'Exempt' }
  const [light, dark] = ratios
  if (light === undefined || dark === undefined) return undefined
  const ratio = Math.min(light, dark)
  const passes = ratio >= threshold
  return { tone: passes ? 'success' : 'warning', label: `${passes ? 'AA' : 'Low'} ${ratio.toFixed(2)}` }
}

export function TokenMappingRow({ token, light, dark, review, selected, focused, onFocus, onOpen }: {
  token: ColourToken; light: Mapping; dark: Mapping; review: SemanticTokenReview; selected: boolean; focused: boolean
  onFocus: () => void; onOpen: (fromKeyboard: boolean) => void
}) {
  const name = tokenPath(token)
  const badge = contrastLabel(review)
  const count = review.components?.size ?? 0
  const label = `${name}, light ${mappingLabel(light)}, dark ${mappingLabel(dark)}, contrast ${badge?.label ?? 'unavailable'}, used by ${count} ${count === 1 ? 'component' : 'components'}`
  return <div role="row" className="token-mapping-row" aria-label={label} aria-selected={selected} tabIndex={focused ? 0 : -1}
    data-search-target={encodeURIComponent(token)} onFocus={onFocus} onClick={event => {
      event.currentTarget.focus()
      onOpen(false)
    }} onKeyDown={event => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      onOpen(true)
    }}>
    <div role="rowheader" className="token-mapping-name"><code title={name}>{name}</code></div>
    <MappingCell mode="Light" mapping={light} />
    <MappingCell mode="Dark" mapping={dark} />
    <div role="gridcell" className="token-mapping-contrast">{badge
      ? <span className="setup-badge token-mapping-badge" data-tone={badge.tone}>{badge.label}</span>
      : <span aria-label="Contrast unavailable">—</span>}</div>
    <div role="gridcell" className="token-mapping-used"><span className="token-mapping-mode" aria-hidden="true">Used </span>{count}</div>
  </div>
}

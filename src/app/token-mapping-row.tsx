import type { ColourToken } from '../domain/foundations.ts'
import { colourTokenPath, primitiveShadeParts, type ColourSettings } from '../domain/colours.ts'
import type { SemanticTokenReview } from '../domain/semantic-colour-groups.ts'

export function tokenPath(token: string) {
  return token.startsWith('colour.') ? colourTokenPath(token as ColourToken) : token.replaceAll('.', '/')
}

export function primitiveShadeLabel(token: ColourToken, names?: ColourSettings['names']) {
  if (names) {
    const parts = primitiveShadeParts(token)
    const name = parts && Object.hasOwn(names, parts.palette) ? names[parts.palette] : undefined
    if (parts && name) return name + '/' + parts.shade
  }
  return tokenPath(token)
}

type Mapping = { shade: ColourToken | undefined; colour: string | undefined }

function mappingLabel({ shade, colour }: Mapping, names: ColourSettings['names']) {
  return colour ? shade ? primitiveShadeLabel(shade, names) : colour.toUpperCase() : 'Unmapped'
}

function MappingCell({ mode, mapping, label }: { mode: 'Light' | 'Dark'; mapping: Mapping; label: string }) {
  const shadeSeparator = label.lastIndexOf('/')
  return <div role="gridcell" className="token-mapping-value">
    <span className="token-mapping-mode" aria-hidden="true">{mode}</span>
    <span className="shade-chip" data-missing={!mapping.colour} style={{ backgroundColor: mapping.colour }} aria-hidden="true" />
    <code title={label}>{shadeSeparator < 0 ? label : <>
      <span>{label.slice(0, shadeSeparator)}</span>{label.slice(shadeSeparator)}
    </>}</code>
  </div>
}

function contrastLabel({ exempt, excluded, unmapped, ratios, threshold, contrastWarnings }: SemanticTokenReview) {
  if (unmapped) return { tone: 'warning', label: 'Unmapped' }
  if (exempt) return { tone: 'neutral', label: 'Exempt' }
  const [light, dark] = ratios
  if (contrastWarnings.length && (light === undefined || dark === undefined || Math.min(light, dark) >= threshold)) {
    return { tone: 'warning', label: 'Review' }
  }
  if (excluded) return { tone: 'neutral', label: 'Not allowed' }
  if (light === undefined || dark === undefined) return undefined
  const ratio = Math.min(light, dark)
  const passes = ratio >= threshold
  return { tone: passes ? 'success' : 'warning', label: `${passes ? 'AA' : 'Low'} ${ratio.toFixed(2)}` }
}

export function TokenMappingRow({ token, light, dark, paletteNames, review, selected, focused, onFocus, onOpen }: {
  token: ColourToken; light: Mapping; dark: Mapping; review: SemanticTokenReview; selected: boolean; focused: boolean
  paletteNames: ColourSettings['names']
  onFocus: () => void; onOpen: (fromKeyboard: boolean) => void
}) {
  const name = tokenPath(token)
  const badge = contrastLabel(review)
  const count = review.components?.size ?? 0
  const lightLabel = mappingLabel(light, paletteNames), darkLabel = mappingLabel(dark, paletteNames)
  const label = `${name}, light ${lightLabel}, dark ${darkLabel}, contrast ${badge?.label ?? 'unavailable'}, used by ${count} ${count === 1 ? 'component' : 'components'}${badge?.tone === 'warning' ? ', open token editor to review' : ''}`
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
    <MappingCell mode="Light" mapping={light} label={lightLabel} />
    <MappingCell mode="Dark" mapping={dark} label={darkLabel} />
    <div role="gridcell" className="token-mapping-contrast">{badge
      ? <span className="setup-badge token-mapping-badge" data-tone={badge.tone}>{badge.label}</span>
      : <span aria-label="Contrast unavailable">—</span>}</div>
    <div role="gridcell" className="token-mapping-used"><span className="token-mapping-mode" aria-hidden="true">Used </span>{count}</div>
  </div>
}

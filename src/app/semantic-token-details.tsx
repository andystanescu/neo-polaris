import type { Ref } from 'react'
import { normaliseHex, type Colours, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import type { SemanticTokenReview } from '../domain/semantic-colour-groups.ts'
import { SelectInput } from './form-fields.tsx'
import { tokenPath } from './token-mapping-row.tsx'

export function SemanticTokenDetails({ token, colours, bindings, modes, options, review, project, headingRef, onChange, onClose }: {
  token: ColourToken; colours: Colours; bindings: SemanticBindings; modes: { light: Colours; dark: Colours }
  options: ReadonlyMap<ColourToken, string>; review: SemanticTokenReview; project: Project; headingRef: Ref<HTMLHeadingElement>
  onChange: (colours: Colours, bindings: SemanticBindings) => void; onClose?: () => void
}) {
  const mapping = bindings[token]
  const value = modes.light[token]
  const users = [...(review.components ?? [])].map(id => project.entities[id]?.name ?? id)
  return <>
    <header className="semantic-token-header">
      <h2 id="semantic-token-editor-heading" ref={headingRef} tabIndex={-1}>{tokenPath(token)}</h2>
      {onClose && <button className="onboarding-button" type="button" onClick={onClose}>Close</button>}
    </header>
    {review.background && <p className="shade-note">Checked on <code>{tokenPath(review.background)}</code></p>}
    {(['light', 'dark'] as const).map((mode, index) => {
      const shade = mapping?.[mode]
      const ratio = review.ratios[index]
      const light = mode === 'light'
      return <div key={mode} className="semantic-mapping-controls">
        <SelectInput label={light ? 'Light' : 'Dark'} aria-label={`${token} ${mode} mapping`}
          value={shade ?? (!light && mapping?.darkDirect ? 'direct' : '')} onChange={event => {
            const chosen = event.currentTarget.value as ColourToken | '' | 'direct'
            const next = { ...mapping }
            if (chosen && chosen !== 'direct' && options.has(chosen)) {
              if (light && !mapping?.light && value) next.direct = value
              next[mode] = chosen
            } else {
              delete next[mode]
              if (!light && !chosen) delete next.darkDirect
            }
            onChange(colours, { ...bindings, [token]: next })
          }}>
          <option value="">{light ? 'Use direct colour' : 'Use light colour'}</option>
          {!light && mapping?.darkDirect && <option value="direct">Use direct dark colour</option>}
          {shade && !options.has(shade) && <option value={shade}>{tokenPath(shade)} · {colours[shade] ?? 'Missing'}</option>}
          {[...options].map(([id, colour]) => <option key={id} value={id}>{tokenPath(id)} · {colour}</option>)}
        </SelectInput>
        {light ? <label className="editor-field semantic-direct-colour">Direct colour
          <input aria-label={`${token} direct colour`} type="color" disabled={Boolean(shade && colours[shade])}
            value={normaliseHex(value ?? '') ?? '#000000'} onChange={event => {
              const direct = event.currentTarget.value
              onChange({ ...colours, [token]: direct }, { ...bindings, [token]: { ...mapping, direct } })
            }} />
        </label> : mapping?.darkDirect && !shade && <label className="editor-field semantic-direct-colour">Direct dark colour
          <input aria-label={`${token} direct dark colour`} type="color" value={normaliseHex(mapping.darkDirect) ?? '#000000'}
            onChange={event => onChange(colours, { ...bindings, [token]: { ...mapping, darkDirect: event.currentTarget.value } })} />
        </label>}
        <p className="shade-note">{modes[mode][token]}{review.exempt ? ' · Exempt'
          : ratio === undefined || review.unmapped ? '' : ` · ${ratio.toFixed(2)}∶1 · ${ratio >= review.threshold ? 'AA' : 'Low'}`}</p>
      </div>
    })}
    <div className="semantic-token-usage">
      <h3>Used by</h3>
      {users.length ? <ul>{users.map((name, index) => <li className="setup-badge" key={index}>{name}</li>)}</ul>
        : <p className="shade-note">No components use this token yet.</p>}
    </div>
  </>
}

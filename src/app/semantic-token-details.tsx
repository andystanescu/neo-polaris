import type { Ref } from 'react'
import { paletteShadeSteps, type Colours, type Palette, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { mappedShade, type SemanticTokenReview } from '../domain/semantic-colour-groups.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { IconButton } from './icon-button.tsx'
import { SelectInput } from './form-fields.tsx'
import { ShadePicker } from './shade-picker.tsx'
import { tokenPath } from './token-mapping-row.tsx'

type Mode = 'light' | 'dark'

export function SemanticTokenDetails({ token, colours, bindings, saved, savedBindings, modes, palettes, paletteNames, fallback,
  backgrounds, review, project, headingRef, onChange, onClose, onDelete, deleteDialogId }: {
  token: ColourToken; colours: Colours; bindings: SemanticBindings; saved: Colours; savedBindings: SemanticBindings
  modes: { light: Colours; dark: Colours }; palettes: readonly Palette[]; paletteNames: Readonly<Partial<Record<string, string>>>
  fallback: SemanticBindings[ColourToken]; backgrounds: readonly ColourToken[]; review: SemanticTokenReview
  project: Project; headingRef: Ref<HTMLHeadingElement>
  onChange: (colours: Colours, bindings: SemanticBindings) => void; onClose?: () => void
  onDelete: () => void; deleteDialogId: string
}) {
  const mapping = bindings[token]
  const background = review.background
  const backgroundName = background && tokenPath(background)
  const lightShade = mappedShade(mapping, 'light')
  const darkShade = mappedShade(mapping, 'dark')
  const paletteId = (shade: ColourToken | undefined) => palettes.find(palette => paletteShadeSteps(palette).some(step =>
    shade === 'colour.' + palette.id + '.' + step && palette.shades[step]))?.id
  const lightPalette = paletteId(lightShade), darkPalette = paletteId(darkShade)
  const sharedPalette = lightPalette && lightPalette === darkPalette ? lightPalette : undefined

  function update(next: NonNullable<SemanticBindings[ColourToken]>) {
    onChange(colours, { ...bindings, [token]: next })
  }

  function chooseShade(mode: Mode, shade: ColourToken) {
    const next = { ...mapping, [mode]: shade }
    if (mode === 'light') delete next.direct
    else delete next.darkDirect
    update(next)
  }

  return <>
    <header className="semantic-token-header">
      <h2 id="semantic-token-editor-heading" ref={headingRef} tabIndex={-1}>{tokenPath(token)}</h2>
      <div className="semantic-token-actions">
        <IconButton label="Delete token" variant="destructive" aria-haspopup="dialog" aria-controls={deleteDialogId} onClick={onDelete}>
          <span className="palette-action-icon palette-delete-icon" aria-hidden="true" />
        </IconButton>
        {onClose && <button className="onboarding-button" type="button" onClick={onClose}>Close</button>}
      </div>
    </header>
    {review.threshold > 0 && <SelectInput className="semantic-background-select" label="Checked on" value={mapping?.background ?? ''} onChange={event => {
      const chosen = backgrounds.find(id => id === event.currentTarget.value)
      const next = { ...mapping }
      if (chosen) next.background = chosen
      else delete next.background
      update(next)
    }}>
      <option value="">{review.defaultBackground ? tokenPath(review.defaultBackground) : 'Default background unavailable'}</option>
      {mapping?.background && !backgrounds.includes(mapping.background) &&
        <option value={mapping.background}>{tokenPath(mapping.background)} · Missing</option>}
      {backgrounds.filter(id => id !== review.defaultBackground || id === mapping?.background).map(id =>
        <option key={id} value={id}>{tokenPath(id)}</option>)}
    </SelectInput>}
    {(['light', 'dark'] as const).map((mode, index) => {
      const shade = mappedShade(mapping, mode)
      const modeValue = modes[mode][token]
      const light = mode === 'light'
      const label = light ? 'Light' : 'Dark'
      const fieldValue = shade && modeValue ? tokenPath(shade) : 'Unmapped'
      const ratio = review.ratios[index]
      const savedMapping = savedBindings[token]
      const savedShade = mappedShade(savedMapping, mode)
      const previous = saved[token] && savedShade !== shade ? savedShade ? tokenPath(savedShade) : 'Unmapped' : undefined
      const passing = ratio !== undefined && ratio >= review.threshold
      return <div key={mode} className="semantic-mapping-controls">
        <ShadePicker label={label} title={label + ' · ' + tokenPath(token)} fieldValue={fieldValue}
          fieldColour={modeValue} palettes={palettes} names={paletteNames}
          current={shade} fallback={mappedShade(fallback, mode)} previous={previous}
          pair={background && backgroundName ? { label: backgroundName, colour: modes[mode][background], threshold: review.threshold, exempt: review.exempt } : undefined}
          onChoose={chosen => chooseShade(mode, chosen)} />
        {!modeValue ? <ul className="semantic-compliance-list"><ComplianceRow size="detail" result="pending"
          check={shade ? 'Mapped shade is missing. Choose a primitive shade.' : 'Choose a primitive shade.'} /></ul>
          : review.exempt ? <p className="shade-note">Exempt from contrast checks.</p>
          : review.threshold > 0 && <ul className="semantic-compliance-list">{ratio !== undefined && backgroundName
            ? <ComplianceRow size="detail" result={passing ? 'pass' : 'fail'} check={`${ratio.toFixed(2)}:1 on ${backgroundName} · ${passing ? 'AA' : 'Fail'}`} />
            : <ComplianceRow size="detail" result="pending" check={backgroundName ? `Waiting for ${backgroundName} to be mapped` : 'Choose a background to check contrast'} />}
          </ul>}
      </div>
    })}
    {(review.alternates.length > 0 || (lightPalette && darkPalette)) && <div className="semantic-token-checks">
      <h3>Also checked</h3>
      <ul className="semantic-compliance-list">
        {review.alternates.map(({ background: alternate, ratio }) => <ComplianceRow key={alternate} size="compact"
          check={'On ' + tokenPath(alternate)} result={ratio === undefined ? 'pending' : ratio >= review.threshold ? 'pass' : 'warning'}
          value={ratio === undefined ? '—' : `${ratio.toFixed(2)}:1`} />)}
        {lightPalette && darkPalette && (sharedPalette ? <ComplianceRow size="compact" check="Same hue in both modes" result="pass" value={sharedPalette} />
          : <ComplianceRow size="compact" check="Different palettes in light and dark" result="info" />)}
      </ul>
    </div>}
    <div className="semantic-token-usage">
      <h3>Used by</h3>
      {review.components?.size ? <UsageBadges users={review.components} project={project} />
        : <p className="shade-note">No components use this token yet.</p>}
      {review.patterns?.size ? <><h4>Patterns</h4><UsageBadges users={review.patterns} project={project} /></> : null}
      {review.layouts?.size ? <><h4>Layouts</h4><UsageBadges users={review.layouts} project={project} /></> : null}
    </div>
  </>
}

function UsageBadges({ users, project }: { users: ReadonlySet<string>; project: Project }) {
  return <ul>{[...users].map(id => <li className="setup-badge" key={id}>{project.entities[id]?.name ?? id}</li>)}</ul>
}

import { useId, useRef, type Ref } from 'react'
import { entityDependencyHref } from '../domain/asset-dependencies.ts'
import { primitiveShadeParts, type Colours, type Palette, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { mappedShade, type SemanticTokenReview } from '../domain/semantic-colour-groups.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { contrastPairHref } from './contrast-matrix-location.ts'
import { IconButton } from './icon-button.tsx'
import { SelectInput } from './form-fields.tsx'
import { ShadePicker } from './shade-picker.tsx'
import { primitiveShadeLabel, tokenPath } from './token-mapping-row.tsx'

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
  const pickerId = useId()
  const backgroundPicker = useRef<HTMLSelectElement>(null)
  const mapping = bindings[token]
  const background = review.background
  const backgroundName = background && tokenPath(background)
  const missingShade = (['light', 'dark'] as const).find(mode => !modes[mode][token])
  const otherWarnings = review.contrastWarnings.filter(warning => warning.background !== background &&
    !review.alternates.some(alternate => alternate.background === warning.background && alternate.ratio !== undefined))
  const lightShade = mappedShade(mapping, 'light')
  const darkShade = mappedShade(mapping, 'dark')
  const paletteId = (shade: ColourToken | undefined) => {
    const parts = shade && primitiveShadeParts(shade)
    if (parts && palettes.some(palette => palette.id === parts.palette && palette.shades[parts.shade])) return parts.palette
  }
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

  function shadeAction(mode: Mode) {
    const label = mode === 'light' ? 'Light' : 'Dark'
    return palettes.length > 0
      ? <button type="button" className="semantic-compliance-action" popoverTarget={`${pickerId}-${mode}`}
        aria-label={`Choose ${label} shade for ${tokenPath(token)}`}>Choose shade</button>
      : <a className="semantic-compliance-action" href="#foundations/colours/primitives">Add palette</a>
  }

  function backgroundAction(background: ColourToken | undefined, mode: Mode) {
    return background && backgrounds.includes(background)
      ? <a className="semantic-compliance-action" href={`#foundations/colours/${encodeURIComponent(background)}`}
        aria-label={`Map ${mode === 'light' ? 'Light' : 'Dark'} for ${tokenPath(background)}`}>Map background</a>
      : <button type="button" className="semantic-compliance-action" onClick={() => backgroundPicker.current?.focus()}>Choose background</button>
  }

  function warningAction(background: ColourToken, mode: Mode) {
    if (missingShade) return shadeAction(missingShade)
    if (!backgrounds.includes(background)) return backgroundAction(background, mode)
    const missingBackground = (['light', 'dark'] as const).find(mode => !modes[mode][background])
    if (missingBackground) return backgroundAction(background, missingBackground)
    return <a className="semantic-compliance-action" href={contrastPairHref(token, background, mode)}
      aria-label={`See fix in Contrast Matrix for ${tokenPath(token)} on ${tokenPath(background)} in ${mode} mode`}>See fix</a>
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
    {review.threshold > 0 && <SelectInput ref={backgroundPicker} label="Checked on" value={mapping?.background ?? ''} onChange={event => {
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
    {review.excluded && <ul className="semantic-compliance-list">
      <ComplianceRow size="detail" result="info" check="This pair is marked as not allowed." />
    </ul>}
    {(['light', 'dark'] as const).map((mode, index) => {
      const shade = mappedShade(mapping, mode)
      const modeValue = modes[mode][token]
      const light = mode === 'light'
      const label = light ? 'Light' : 'Dark'
      const fieldValue = shade && modeValue ? primitiveShadeLabel(shade, paletteNames) : 'Unmapped'
      const ratio = review.ratios[index]
      const savedMapping = savedBindings[token]
      const savedShade = mappedShade(savedMapping, mode)
      const previous = saved[token] && savedShade !== shade ? savedShade ? primitiveShadeLabel(savedShade, paletteNames) : 'Unmapped' : undefined
      const passing = ratio !== undefined && ratio >= review.threshold
      return <div key={mode} className="semantic-mapping-controls">
        <ShadePicker popoverId={`${pickerId}-${mode}`} label={label} title={label + ' · ' + tokenPath(token)} fieldValue={fieldValue}
          fieldColour={modeValue} palettes={palettes} names={paletteNames}
          current={shade} fallback={mappedShade(fallback, mode)} previous={previous}
          pair={!review.excluded && background && backgroundName ? { label: backgroundName, colour: modes[mode][background], threshold: review.threshold, exempt: review.exempt } : undefined}
          onChoose={chosen => chooseShade(mode, chosen)} />
        {!modeValue ? <ul className="semantic-compliance-list"><ComplianceRow size="detail" result="pending"
          check={shade ? 'Mapped shade is missing.' : `${label} shade is unmapped.`} action={shadeAction(mode)} /></ul>
          : review.exempt ? <p className="shade-note">Exempt from contrast checks.</p>
          : review.threshold > 0 && !review.excluded && <ul className="semantic-compliance-list">{ratio !== undefined && background && backgroundName
            ? <ComplianceRow size="detail" result={passing ? 'pass' : 'warning'} check={`${ratio.toFixed(2)}:1 on ${backgroundName} · ${passing ? 'AA' : 'Below AA'}`}
              action={passing ? undefined : warningAction(background, mode)} />
            : <ComplianceRow size="detail" result={background || backgrounds.length ? 'pending' : 'info'}
              check={backgroundName ? `Waiting for ${backgroundName} to be mapped`
                : backgrounds.length ? 'Choose a background to check contrast' : 'Contrast checks need a background token.'}
              action={background || backgrounds.length ? backgroundAction(background, mode) : undefined} />}
          </ul>}
      </div>
    })}
    {otherWarnings.length > 0 && <div className="semantic-token-checks">
      <h3>Other WCAG AA warnings</h3>
      <ul className="semantic-compliance-list">{otherWarnings.map(({ background, mode, ratio }) =>
        <ComplianceRow key={`${background}:${mode}`} size="compact" result="warning"
          check={`On ${tokenPath(background)} · ${mode === 'light' ? 'Light' : 'Dark'}`} value={`${ratio.toFixed(2)}:1`}
          action={warningAction(background, mode)} />)}</ul>
    </div>}
    {(review.alternates.length > 0 || (lightPalette && darkPalette)) && <div className="semantic-token-checks">
      <h3>Also checked</h3>
      <ul className="semantic-compliance-list">
        {review.alternates.map(({ background: alternate, ratio }) => {
          const warning = review.contrastWarnings.find(check => check.background === alternate && check.ratio === ratio)
          const missingBackground = (['light', 'dark'] as const).find(mode => !modes[mode][alternate])
          const action = warning ? warningAction(alternate, warning.mode) : missingShade ? shadeAction(missingShade)
            : missingBackground ? backgroundAction(alternate, missingBackground) : undefined
          return <ComplianceRow key={alternate} size="compact"
            check={'On ' + tokenPath(alternate)} result={ratio === undefined ? 'pending' : warning ? 'warning' : 'pass'}
            value={ratio === undefined ? '—' : `${ratio.toFixed(2)}:1`} action={action} />
        })}
        {lightPalette && darkPalette && (sharedPalette ? <ComplianceRow size="compact" check="Same hue in both modes" result="pass"
          value={(Object.hasOwn(paletteNames, sharedPalette) ? paletteNames[sharedPalette] : undefined) ?? sharedPalette} />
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
  return <ul>{[...users].map(id => {
    const entity = project.entities[id]
    return <li className="setup-badge" key={id}>{entity ? <a href={entityDependencyHref(entity.kind, id)}>{entity.name}</a> : id}</li>
  })}</ul>
}

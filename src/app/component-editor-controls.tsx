import { useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { componentStateHas, matchingPreviewState } from '../domain/component-states.ts'
import { availableComponentStates, canRemoveComponentState, componentCellKey, componentCellLabel, componentStateBehaviour,
  componentDarkElevation, componentStateLabel, componentStateRows, firstComponentCell, openComponent, componentCells, hasPersistentActiveState,
  resolvedComponentBindings, selectedComponentVersion, showsComponentFocus, variantComponentStates,
  type ComponentAxis, type ComponentCell, type ComponentCheck } from '../domain/component-editor.ts'
import type { ComponentVersion } from '../domain/project.ts'
import { buttonAccessibleName, buttonDimensions, buttonDimensionValue, buttonFields, buttonIconVisible, buttonLabel, buttonPresentation,
  isButtonContract } from '../domain/button-contract.ts'
import { ComponentMeasurements, type ComponentMeasurement } from './component-measurements.tsx'
import type { publishedFoundationState } from '../domain/foundation-publication.ts'
import { FilterTag } from './filter-tag.tsx'
import { PalettePanel } from './palette-panel.tsx'
import { IconButton } from './icon-button.tsx'
import trash from './assets/icon-trash.svg'
import pencil from './assets/icon-pencil.svg'
import { ComplianceRow } from './compliance-row.tsx'
import { savedVersionOptions, VersionPicker, type VersionOption } from './version-picker.tsx'
import layers from './assets/icon-layers.svg'
import send from './assets/component-send.svg'
import previewSend from './assets/component-send-preview.svg'
import focus from './assets/component-focus.svg'
import book from './assets/icon-book-open.svg'
import eye from './assets/eye.svg'
import chevron from './assets/icon-chevron-down.svg'
import { tokenPath } from './token-mapping-row.tsx'
import { resolveFilterPresentation, segmentStyles } from '../domain/composition.ts'
import { resolveSemanticColours } from '../domain/colours.ts'
import { FilterTagPreview } from './filter-tag-preview.tsx'
import { TextInputPreview } from './text-input-preview.tsx'
import { keyboardEventShortcut, textInputPresentation } from '../domain/text-input-design.ts'
import { SegmentSpecimen } from './segmented-control.tsx'
import './component-editor.css'

export type FoundationRelease = ReturnType<typeof publishedFoundationState>
export type PreviewMode = 'light' | 'dark'

export function EditorPanel({ title, badge, titleAction, action, children, className }: {
  title: string; badge?: ReactNode; titleAction?: ReactNode; action?: ReactNode; children: ReactNode; className?: string
}) {
  return <PalettePanel title={title} titleAction={titleAction} action={action ?? (badge !== undefined && <span className="setup-badge">{badge}</span>)}
    {...(className ? { className } : {})}>{() => children}</PalettePanel>
}

export function EditorOptionGroup<T extends string>({ options, labels, value, onChange, label }: {
  options: readonly T[]; labels?: Partial<Record<T, string>>; value: T; onChange: (value: T) => void; label: string
}) {
  return <div className="component-options" role="group" aria-label={label}>{options.map(option =>
    <FilterTag key={option} label={labels?.[option] ?? option} selected={value === option} onClick={() => onChange(option)} />)}</div>
}

export const appearanceLabels = { light: 'Light', dark: 'Dark' } as const

const partIcons: Readonly<Record<string, string>> = { container: layers, label: book, icon: send, focus, effect: eye, outline: layers }

export function ComponentEditorRow({ title, detail, badge, selected, onSelect, part, expanded }: {
  title: string; detail?: string | undefined; badge?: string; selected: boolean; onSelect: () => void; part?: string; expanded?: boolean
}) {
  const icon = part && partIcons[part]
  return <button type="button" className="component-editor-row" aria-pressed={expanded === undefined ? selected : undefined}
    aria-expanded={expanded} data-part={Boolean(part)} onClick={onSelect}>
    {icon && <span className="component-part-icon" aria-hidden="true" style={{ '--part-icon': 'url("' + icon + '")' } as CSSProperties} />}
    <strong>{title}</strong>{badge && <span className="setup-badge">{badge}</span>}
    {expanded !== undefined && <span className="component-row-chevron" aria-hidden="true"
      style={{ '--part-icon': 'url("' + chevron + '")' } as CSSProperties} />}
    {detail && <code>{detail}</code>}
  </button>
}

export function ComponentSpecimen({ version, cell, release, mode, compact = false, keyboardFocused = false, measured = false, interaction, onInputValue, onRevealChange }: {
  version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode; compact?: boolean
  keyboardFocused?: boolean; measured?: boolean; interaction?: HTMLAttributes<HTMLElement>
  onInputValue?: ((filled: boolean, valid: boolean) => void) | undefined
  onRevealChange?: ((revealed: boolean) => void) | undefined
}) {
  const current = selectedComponentVersion(version, cell)
  const settings = openComponent(current)
  const foundations = release.project.foundations
  const values = resolvedComponentBindings(current, foundations, release.bindings, mode)
  const state = componentStateBehaviour(settings, cell.state)
  const has = (feature: string) => componentStateHas(state, feature)
  const disabled = has('disabled')
  const selected = interaction?.['aria-checked'] ?? interaction?.['aria-pressed'] ??
    (has('selected') || has('current') || (!has('unselected') && values.selected === 'true'))
  if (current.structure.presentation === 'text-input') return <TextInputPreview design={textInputPresentation(current, foundations, values)}
    interactive={Boolean(interaction) && !compact} state={state} interaction={interaction} onInputValue={onInputValue} onRevealChange={onRevealChange} />
  if (current.structure.presentation === 'filter-tag' || current.structure.presentation === 'filter-tag-group') {
    try {
      const project = { ...release.project, foundations: { ...foundations, colours: resolveSemanticColours(foundations.colours, release.bindings, mode) } }
      const design = resolveFilterPresentation(current, project)
      return <FilterTagPreview key={cell.variant + ':' + cell.size} design={design} interactive={Boolean(interaction) && !compact}
        state={state} interaction={interaction} />
    } catch (error) { return <span>{error instanceof Error ? error.message : 'Filter preview unavailable.'}</span> }
  }
  const base = Object.fromEntries(Object.entries(current.structure.styles).map(([name, property]) => [name, values[property]]))
  if (current.structure.presentation === 'segment') return <SegmentSpecimen label={String(values[current.structure.content ?? 'label'] ?? '')}
    style={segmentStyles(current, foundations, values, base)} interactive={Boolean(interaction) && !compact}
    key={cell.variant} selected={selected === true} state={state} interaction={interaction} />
  const isButton = isButtonContract(current)
  if (mode === 'dark') Object.assign(base, componentDarkElevation(current, release.darkElevation))
  const button = isButton ? buttonPresentation(current, values, foundations, base) : undefined
  const styles = (button?.styles ?? base) as CSSProperties
  const focused = showsComponentFocus(settings, cell.state, !disabled && keyboardFocused)
  if (button?.focus && focused) Object.assign(styles, {
    outline: button.focus.width + 'px solid ' + button.focus.colour, outlineOffset: button.focus.offset,
  })
  if (!button && focused) {
    styles.outline = '2px solid ' + String(values.focus || styles.outlineColor || 'currentColor')
    styles.outlineOffset = 2
  }
  const iconChoice = typeof values.icon === 'string' ? foundations.icons?.[values.icon] : undefined
  const iconDetails = typeof values.icon === 'string' ? release.project.iconDetails?.[values.icon] : undefined
  const originalSize = Number.parseFloat(String(values.iconSize ?? '18')) || 18
  const iconSize = iconDetails?.sizeOverrides?.[originalSize] ?? originalSize
  const icon = (button ? button.showIcon && iconChoice : values.showIcon === 'true' && settings.parts.find(part => part.id === 'icon')?.status !== 'na') &&
    <span className="component-specimen-icon" aria-hidden="true" style={{
      '--part-icon': 'url("' + (iconChoice ? 'data:image/svg+xml,' + encodeURIComponent(iconChoice) : previewSend) + '")',
      width: iconSize, height: iconSize, ...(values.iconColour ? { color: values.iconColour } : {}),
    } as CSSProperties} />
  const title = button ? buttonLabel(current, values) : values[current.structure.content ?? ''] ?? 'Component'
  const accessibleName = !compact && button ? buttonAccessibleName(current, values) : ''
  const props = { className: 'component-specimen', style: styles, 'data-compact': compact, 'data-state': state,
    'data-disabled': disabled || undefined, 'data-selected': selected || undefined, 'aria-busy': has('loading') || undefined,
    'aria-current': has('current') || undefined,
    'data-focus-ring': focused || undefined,
    'data-type': settings.type, 'data-size': cell.size, 'data-interactive': Boolean(interaction),
    'aria-label': accessibleName || undefined }
  const content = <>{settings.iconPosition !== 'Trailing' && icon}
    {measured && title ? <span className="component-measured-label">{title}</span> : title}
    {settings.iconPosition && settings.iconPosition !== 'Leading' && icon}</>
  if (!interaction || settings.type === 'Tag') {
    return <span {...props} {...interaction} role={accessibleName ? 'img' : undefined}>{content}</span>
  }
  if (settings.type === 'Text Input') return <input {...props} {...interaction} type="text" disabled={disabled}
    placeholder={String(title)} aria-label={String(title || 'Preview input')} />
  return <button {...props} {...interaction} type="button" disabled={disabled} role={settings.type === 'Switch' ? 'switch' : undefined}
    aria-label={props['aria-label'] || (String(title).trim() ? undefined : settings.type + ' preview')}>{content}</button>
}

function usePreviewInteraction(version: ComponentVersion, cell: ComponentCell) {
  const settings = openComponent(version)
  const persistentActive = hasPersistentActiveState(settings, cell.variant)
  const base = componentStateBehaviour(settings, cell.state)
  const baseHas = (feature: string) => componentStateHas(base, feature)
  const current = selectedComponentVersion(version, cell)
  const more = current.properties.kind?.kind === 'text' && current.properties.kind.value === 'more'
  const switchControl = settings.type === 'Switch'
  const toggle = persistentActive || switchControl || settings.type === 'List Item' || settings.type === 'Segment' ||
    (settings.tagBehaviour === 'filter' && !more)
  const expandable = settings.tagBehaviour === 'filter' && more
  const defaultSelected = baseHas('selected') || baseHas('current') || baseHas('on') || baseHas('active') ||
    (!baseHas('unselected') && current.properties.selected?.kind === 'text' && current.properties.selected.value === 'true')
  const defaultExpanded = baseHas('expanded')
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [selected, setSelected] = useState(defaultSelected)
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [focused, setFocused] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const [inputValue, setInputValue] = useState<{ filled: boolean; valid: boolean }>()
  const [revealed, setRevealed] = useState<boolean>()
  const states = variantComponentStates(settings, cell.variant)
  const selectedDisabled = baseHas('disabled')
  const features = new Set(base.split(' + ').filter(feature => !['default', 'hover', 'focus', 'focus visible', 'pressed'].includes(feature)))
  if (toggle) {
    for (const feature of ['active', 'on', 'off', 'selected', 'unselected']) features.delete(feature)
    if (persistentActive) { if (selected) features.add('active') }
    else if (switchControl) features.add(selected ? 'on' : 'off')
    else features.add(selected ? 'selected' : 'unselected')
  }
  if (expandable) {
    features.delete('expanded'); features.delete('collapsed')
    features.add(expanded ? 'expanded' : 'collapsed')
  }
  if (inputValue) {
    for (const feature of ['empty', 'filled', 'valid', 'invalid', 'error']) features.delete(feature)
    features.add(inputValue.filled ? 'filled' : 'empty')
    features.add(inputValue.valid ? 'valid' : 'invalid')
    if (!inputValue.valid) features.add('error')
  }
  if (revealed !== undefined) {
    features.delete('revealed'); features.delete('masked')
    features.add(revealed ? 'revealed' : 'masked')
  }
  if (pressed) features.add('pressed')
  if (hovered) features.add('hover')
  if (focused) features.add('focus')
  if (keyboardFocus) features.add('focus visible')
  const changed = selected !== defaultSelected || expanded !== defaultExpanded || inputValue !== undefined || revealed !== undefined
  const state = selectedDisabled || (!changed && !pressed && !hovered && !focused) ? cell.state
    : matchingPreviewState(states.map(name => ({ name, behaviour: componentStateBehaviour(settings, name) })), features)
      ?? (changed ? states.find(name => componentStateBehaviour(settings, name) === 'default') : undefined) ?? cell.state
  const releasePress = () => setPressed(false)
  const interaction: HTMLAttributes<HTMLElement> = {
    ...(toggle ? {
      ...(switchControl || settings.type === 'Segment' ? { 'aria-checked': selected } : { 'aria-pressed': selected }),
      onClick: () => setSelected(value => settings.type === 'Segment' || !value),
    } : {}),
    ...(expandable ? { 'aria-expanded': expanded, onClick: () => setExpanded(value => !value) } : {}),
    onPointerEnter: event => { if (event.pointerType !== 'touch') setHovered(true) },
    onPointerLeave: () => { setHovered(false); releasePress() },
    onPointerDown: event => { if (event.button === 0) { setKeyboardFocus(false); setPressed(true) } },
    onPointerUp: releasePress,
    onPointerCancel: releasePress,
    onFocus: event => { setFocused(true); setKeyboardFocus(event.currentTarget.matches(':focus-visible')) },
    onBlur: () => { setFocused(false); setKeyboardFocus(false); releasePress() },
    onKeyDown: event => {
      setKeyboardFocus(event.currentTarget.matches(':focus-visible'))
      if (event.currentTarget.tagName === 'BUTTON' && (event.key === ' ' || event.key === 'Enter')) setPressed(true)
    },
    onKeyUp: releasePress,
  }
  return { previewCell: { ...cell, state }, keyboardFocused: !selectedDisabled && keyboardFocus, interaction,
    onInputValue: (filled: boolean, valid: boolean) => setInputValue({ filled, valid }), onRevealChange: setRevealed }
}

export function InteractiveCompositionSpecimen({ version, release, mode }: {
  version: ComponentVersion; release: FoundationRelease; mode: PreviewMode
}) {
  const cell = firstComponentCell(openComponent(version))
  const { previewCell, keyboardFocused, interaction, onInputValue, onRevealChange } = usePreviewInteraction(version, cell)
  return <ComponentSpecimen version={version} cell={previewCell} release={release} mode={mode}
    keyboardFocused={keyboardFocused} interaction={interaction} onInputValue={onInputValue} onRevealChange={onRevealChange} />
}

export function InteractiveComponentPreview({ version, cell, release, mode, zoom, measure }: {
  version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode
  zoom: number; measure: boolean
}) {
  const { previewCell, keyboardFocused, interaction, onInputValue, onRevealChange } = usePreviewInteraction(version, cell)
  const current = selectedComponentVersion(version, previewCell)
  const dimensions = isButtonContract(current) ? buttonDimensions(current) : []
  const values = measure ? resolvedComponentBindings(current, release.project.foundations, release.bindings, mode) : {}
  const measurements: ComponentMeasurement[] = measure ? dimensions.map(field => {
    const value = buttonDimensionValue(current, values, field)
    return { style: field.style, label: field.label, value: typeof value === 'number' ? value + 'px' : value }
  }) : []
  if (measure && dimensions.length && buttonIconVisible(current) && buttonLabel(current, values).trim() &&
    typeof values.icon === 'string' && release.project.foundations.icons?.[values.icon]) {
    const value = values[buttonFields(current).iconGap]
    measurements.push({ style: 'gap', label: 'Icon spacing', value: typeof value === 'number' ? value + 'px' : value || '8px' })
  }
  if (measure && !dimensions.length) for (const [style, property] of Object.entries(current.structure.styles)) {
    if (!/padding|radius|height|gap/i.test(style)) continue
    const binding = current.properties[property]
    const label = binding && binding.kind !== 'text' ? tokenPath(binding.token) : style.replace(/([a-z])([A-Z])/g, '$1 $2')
    const value = values[property]
    measurements.push({ style, label, value: typeof value === 'number' ? value + 'px' : value ?? '—' })
  }
  const specimen = <ComponentSpecimen version={version} cell={previewCell} release={release} mode={mode}
    keyboardFocused={keyboardFocused} measured={measurements.length > 0} interaction={interaction}
    onInputValue={onInputValue} onRevealChange={onRevealChange} />
  return <>
    <div className="component-canvas" data-mode={mode} tabIndex={0} role="group" aria-label="Component preview canvas"
      onKeyDown={event => {
        const search = event.currentTarget.querySelector<HTMLInputElement>('.polaris-search-input input[aria-keyshortcuts]:not(:disabled)')
        if (search && search.getAttribute('aria-keyshortcuts') === keyboardEventShortcut(event)) {
          event.preventDefault(); event.stopPropagation(); search.focus()
        }
      }}>
      <div className="component-canvas-specimen" style={{ scale: zoom / 100 }}>
        {measurements.length ? <ComponentMeasurements measurements={measurements}>{specimen}</ComponentMeasurements> : specimen}
      </div>
    </div>
    <p className="component-note">Previewing {componentCellLabel(previewCell)} · {appearanceLabels[mode]}</p>
  </>
}

export function VariantMatrix({ title, version, cell, release, mode, checks, onSelect, onAdd, onRename, onRemove, criterion }: {
  title: string; version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode
  checks: ReadonlyMap<string, readonly ComponentCheck[]>; onSelect: (cell: ComponentCell) => void
  onAdd?: (axis: ComponentAxis) => void; onRename?: (axis: ComponentAxis, name: string) => void
  onRemove?: (axis: ComponentAxis, name: string) => void; criterion?: string
}) {
  const settings = openComponent(version)
  const statesByVariant = new Map(settings.variants.map(variant => [variant, variantComponentStates(settings, variant)]))
  const stateRows = componentStateRows(settings)
  const renameControl = (axis: ComponentAxis, name: string) => {
    const verb = axis === 'states' ? 'Change' : axis === 'variants' && settings.type === 'Button' ? 'Edit' : 'Rename'
    return onRename && (axis !== 'states' || availableComponentStates(settings, name).length > 0) &&
      <IconButton variant="tertiary" label={`${verb} ${axis.slice(0, -1)} ${axis === 'states' ? componentStateLabel(name) : name}`} aria-haspopup="dialog"
        onClick={() => onRename(axis, name)}><img src={pencil} alt="" width={16} height={16} /></IconButton>
  }
  const removeControl = (axis: ComponentAxis, name: string) => onRemove &&
    (axis === 'states' ? canRemoveComponentState(settings, name) : settings[axis].length > 1) &&
    <IconButton variant="tertiary" label={`Remove ${axis.slice(0, -1)} ${axis === 'states' ? componentStateLabel(name) : name}`} aria-haspopup="dialog"
      onClick={() => onRemove(axis, name)}><img src={trash} alt="" width={16} height={16} /></IconButton>
  const count = componentCells(settings).length
  return <EditorPanel title={title} badge={`${count / settings.sizes.length} of ${count}`} className="component-matrix-panel">
    <div className="component-matrix-controls">
      <EditorOptionGroup label="Size" options={settings.sizes} value={cell.size} onChange={size => onSelect({ ...cell, size })} />
      {(onAdd || onRename || onRemove) && <div className="component-options">
        {renameControl('sizes', cell.size)}
        {removeControl('sizes', cell.size)}
        {onAdd && <button type="button" className="doc-add" onClick={() => onAdd('sizes')}>+ Add size</button>}
        {onAdd && <button type="button" className="doc-add" onClick={() => onAdd('variants')}>+ Add variant</button>}
      </div>}
    </div>
    <div className="component-matrix-scroll" style={{ '--matrix-columns': settings.variants.length + 1 } as CSSProperties}>
      <table className="component-matrix">
      <thead><tr><th scope="col">State</th>{settings.variants.map(name => <th key={name} scope="col">
        <div className="component-axis-heading"><span>{name}</span>
          {(onRename || onRemove) && <div className="component-axis-actions">{renameControl('variants', name)}{removeControl('variants', name)}</div>}
        </div>
      </th>)}</tr></thead>
      <tbody>{stateRows.map(state => <tr key={state}><th scope="row">
        <div className="component-axis-heading"><span>{componentStateLabel(state)}</span>
          {(onRename || onRemove) && <div className="component-axis-actions">{renameControl('states', state)}{removeControl('states', state)}</div>}
        </div>
      </th>
        {settings.variants.map(variant => {
          if (!statesByVariant.get(variant)?.includes(state)) return <td key={variant} />
          const candidate = { state, variant, size: cell.size }
          const key = componentCellKey(candidate)
          const results = checks.get(key) ?? []
          const result = criterion ? results.find(check => check.label.startsWith(criterion) &&
            (!check.label.includes(' · ') || check.label.endsWith(appearanceLabels[mode]))) : undefined
          const mark = results.some(check => check.result === 'fail') ? 'fail' : results.some(check => check.result === 'warning') ? 'warning' : undefined
          const selected = key === componentCellKey(cell)
          return <td key={key}><button className="component-variant-cell" type="button" data-result={criterion ? result?.result : undefined}
            aria-label={componentCellLabel(candidate) + (criterion ? ', ' + (result?.value ?? 'Manual check') : mark ? ', ' + mark : '')}
            aria-pressed={selected} onClick={() => onSelect(candidate)}>{criterion ?
              <><strong>{result?.value ?? '—'}</strong><small>{result?.result ?? 'Manual check'}</small></> :
              <><ComponentSpecimen version={version} cell={candidate} mode={mode} release={release} compact />
                {mark && <span className="component-cell-marker" data-tone={mark} aria-hidden="true" />}</>}
          </button></td>
        })}
      </tr>)}
        {onAdd && availableComponentStates(settings, undefined, cell.variant).length > 0 && <tr><td></td><td colSpan={settings.variants.length}>
          <button type="button" className="component-add-cell" onClick={() => onAdd('states')}>+ Add state</button>
        </td></tr>}
      </tbody>
    </table></div>
    <p className="component-note">{criterion ? 'Use the selected cell to inspect its result and bindings.' :
      'Dots flag failures and warnings. Select a cell to edit its bindings.'}</p>
  </EditorPanel>
}

export function ComponentChecksList({ checks, onFix }: {
  checks: readonly ComponentCheck[]; onFix?: (target: NonNullable<ComponentCheck['fix']>) => void
}) {
  return <ul className="semantic-compliance-list">{checks.map(check =>
    <ComplianceRow key={check.id} check={check.label} result={check.result} value={check.value} size="compact"
      {...(check.fix && onFix ? { onOpen: onFix.bind(null, check.fix) } : {})} />)}</ul>
}

export function ComponentVersionField({ versions, selected, dirty, draftOptions, selectedDraft, heading, historyHref, onSelect }: {
  versions: readonly ComponentVersion[]; selected: string; dirty: boolean; heading: string; historyHref: string; onSelect: (id: string) => void
  draftOptions?: readonly VersionOption[] | undefined; selectedDraft?: string | undefined
}) {
  const options = savedVersionOptions(versions)
  if (draftOptions) options.unshift(...draftOptions)
  else if (dirty && versions.length) options.unshift({ id: '', label: 'Working draft', status: 'Draft', meta: 'Unsaved changes' })
  return <VersionPicker label="Version" heading={heading} selected={draftOptions ? selectedDraft ?? selected : dirty ? '' : selected} onChange={onSelect}
    historyHref={historyHref} versions={options} />
}

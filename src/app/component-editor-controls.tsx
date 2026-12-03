import type { CSSProperties, ReactNode } from 'react'
import { componentCellKey, componentCellLabel, componentStateBehaviour, openComponent, resolvedComponentBindings, selectedComponentVersion,
  type ComponentAxis, type ComponentCell, type ComponentCheck } from '../domain/component-editor.ts'
import type { ComponentVersion } from '../domain/project.ts'
import { buttonFields, buttonPartEnabled, buttonPresentation, isButtonContract } from '../domain/button-contract.ts'
import type { publishedFoundationState } from '../domain/foundation-publication.ts'
import { FilterTag } from './filter-tag.tsx'
import { PalettePanel } from './palette-panel.tsx'
import { IconButton } from './icon-button.tsx'
import trash from './assets/icon-trash.svg'
import pencil from './assets/icon-pencil.svg'
import { ComplianceRow } from './compliance-row.tsx'
import { savedVersionOptions, VersionPicker } from './version-picker.tsx'
import layers from './assets/icon-layers.svg'
import send from './assets/component-send.svg'
import previewSend from './assets/component-send-preview.svg'
import focus from './assets/component-focus.svg'
import book from './assets/icon-book-open.svg'
import eye from './assets/eye.svg'
import chevron from './assets/icon-chevron-down.svg'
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

export function ComponentBindingRow({ title, token, value, tone, open, onClick }: {
  title: string; token: string; value?: string | number | undefined; tone?: string | undefined; open?: boolean; onClick: () => void
}) {
  return <button type="button" className="component-binding-row" aria-expanded={open} onClick={onClick}>
    <span>{title}</span><span className="component-binding-data">
      {typeof value === 'string' && /^#[a-f\d]{3,8}$/i.test(value) && <i aria-hidden="true" style={{ backgroundColor: value }} />}
      <code>{token}</code><small data-tone={tone}>{value ?? 'Unresolved'}</small>
    </span>
  </button>
}

export function ComponentSpecimen({ version, cell, release, mode, compact = false, showFocus = false }: {
  version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode; compact?: boolean; showFocus?: boolean
}) {
  const current = selectedComponentVersion(version, cell)
  const settings = openComponent(current)
  const foundations = release.project.foundations
  const values = resolvedComponentBindings(current, foundations, release.bindings, mode)
  const base = Object.fromEntries(Object.entries(current.structure.styles).map(([name, property]) => [name, values[property]]))
  const isButton = isButtonContract(current)
  const shadow = current.properties[isButton ? buttonFields(current).shadow : current.structure.styles.boxShadow ?? '']
  if (mode === 'dark' && shadow?.kind === 'elevation') {
    const dark = release.darkElevation[shadow.token]
    if (dark) Object.assign(base, dark)
  }
  const button = isButton ? buttonPresentation(current, values, foundations, base) : undefined
  const styles = (button?.styles ?? base) as CSSProperties
  const state = componentStateBehaviour(settings, cell.state)
  const focused = showFocus || state === 'focus'
  if (button?.focus && focused) Object.assign(styles, {
    outline: button.focus.width + 'px solid ' + button.focus.colour, outlineOffset: button.focus.offset,
  })
  if (!button && focused) styles.outlineColor = String(values.focus ?? styles.outlineColor ?? '')
  const iconChoice = typeof values.icon === 'string' ? foundations.icons?.[values.icon] : undefined
  const iconDetails = typeof values.icon === 'string' ? release.project.iconDetails?.[values.icon] : undefined
  const originalSize = Number.parseFloat(String(values.iconSize ?? '18')) || 18
  const iconSize = iconDetails?.sizeOverrides?.[originalSize] ?? originalSize
  const icon = (button ? button.showIcon && iconChoice : values.showIcon === 'true') && settings.parts.find(part => part.id === 'icon')?.status !== 'na' &&
    <span className="component-specimen-icon" aria-hidden="true" style={{
      '--part-icon': 'url("' + (iconChoice ? 'data:image/svg+xml,' + encodeURIComponent(iconChoice) : previewSend) + '")',
      width: iconSize, height: iconSize, ...(values.iconColour ? { color: values.iconColour } : {}),
    } as CSSProperties} />
  const title = button ? buttonPartEnabled(current, 'label') && (values[buttonFields(current).label] ?? '')
    : values[current.structure.content ?? ''] ?? 'Component'
  return <span className="component-specimen" style={styles} data-compact={compact} data-state={state}
    data-type={settings.type} data-size={cell.size}>
    {settings.iconPosition !== 'Trailing' && icon}{title}{settings.iconPosition && settings.iconPosition !== 'Leading' && icon}
  </span>
}

export function VariantMatrix({ title, version, cell, release, mode, checks, onSelect, onAdd, onRename, onRemove, criterion }: {
  title: string; version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode
  checks: ReadonlyMap<string, readonly ComponentCheck[]>; onSelect: (cell: ComponentCell) => void
  onAdd?: (axis: ComponentAxis) => void; onRename?: (axis: ComponentAxis, name: string) => void
  onRemove?: (axis: ComponentAxis, name: string) => void; criterion?: string
}) {
  const settings = openComponent(version)
  const renameControl = (axis: ComponentAxis, name: string) => onRename &&
    <IconButton variant="tertiary" label={`Rename ${axis.slice(0, -1)} ${name}`} aria-haspopup="dialog"
      onClick={() => onRename(axis, name)}><img src={pencil} alt="" width={16} height={16} /></IconButton>
  const removeControl = (axis: ComponentAxis, name: string) => onRemove && settings[axis].length > 1 &&
    <IconButton variant="tertiary" label={`Remove ${axis.slice(0, -1)} ${name}`}
      onClick={() => onRemove(axis, name)}><img src={trash} alt="" width={16} height={16} /></IconButton>
  const axisHeading = (axis: 'variants' | 'states', name: string) => <div className="component-axis-heading">
    <span>{name}</span>
    {(onRename || onRemove) && <div className="component-axis-actions">{renameControl(axis, name)}{removeControl(axis, name)}</div>}
  </div>
  return <EditorPanel title={title} badge={settings.variants.length * settings.states.length + ' of ' +
      settings.variants.length * settings.states.length * settings.sizes.length} className="component-matrix-panel">
    <div className="component-matrix-controls">
      <EditorOptionGroup label="Size" options={settings.sizes} value={cell.size} onChange={size => onSelect({ ...cell, size })} />
      {(onAdd || onRename || onRemove) && <div className="component-options">
        {renameControl('sizes', cell.size)}
        {removeControl('sizes', cell.size)}
        {onAdd && <button type="button" className="doc-add" onClick={() => onAdd('sizes')}>+ Add size</button>}
        {onAdd && <button type="button" className="doc-add" onClick={() => onAdd('variants')}>+ Add variant</button>}
      </div>}
    </div>
    <div className="component-matrix-scroll"><table className="component-matrix"
      style={{ '--matrix-columns': settings.variants.length + 1 } as CSSProperties}>
      <thead><tr><th scope="col">State</th>{settings.variants.map(name => <th key={name} scope="col">{axisHeading('variants', name)}</th>)}</tr></thead>
      <tbody>{settings.states.map(state => <tr key={state}><th scope="row">{axisHeading('states', state)}</th>
        {settings.variants.map(variant => {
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
        {onAdd && <tr><td></td><td><button type="button" className="component-add-cell" onClick={() => onAdd('states')}>+ Add state</button></td></tr>}
      </tbody>
    </table></div>
    <p className="component-note">{criterion ? 'Use the selected cell to inspect its result and bindings.' :
      'Dots flag failures and warnings. Select a cell to edit its bindings. New cells copy the selected cell.'}</p>
  </EditorPanel>
}

export function ComponentChecksList({ checks, onFix }: {
  checks: readonly ComponentCheck[]; onFix?: (target: NonNullable<ComponentCheck['fix']>) => void
}) {
  return <ul className="semantic-compliance-list">{checks.map(check =>
    <ComplianceRow key={check.id} check={check.label} result={check.result} value={check.value} size="compact"
      {...(check.fix && onFix ? { onOpen: onFix.bind(null, check.fix) } : {})} />)}</ul>
}

export function ComponentVersionField({ versions, selected, dirty, heading, historyHref, onSelect }: {
  versions: readonly ComponentVersion[]; selected: string; dirty: boolean; heading: string; historyHref: string; onSelect: (id: string) => void
}) {
  const options = savedVersionOptions(versions)
  if (dirty && versions.length) options.unshift({ id: '', label: 'Working draft', status: 'Draft', meta: 'Unsaved changes' })
  return <VersionPicker label="Version" heading={heading} selected={dirty ? '' : selected} onChange={onSelect}
    historyHref={historyHref} versions={options} />
}

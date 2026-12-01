import type { CSSProperties, ReactNode } from 'react'
import { componentCellKey, componentCellLabel, openComponent, resolvedComponentBindings, selectedComponentVersion,
  type ComponentCell, type ComponentCheck } from '../domain/component-editor.ts'
import type { ComponentVersion } from '../domain/project.ts'
import type { publishedFoundationState } from '../domain/foundation-publication.ts'
import { FilterTag } from './filter-tag.tsx'
import { PalettePanel } from './palette-panel.tsx'
import { ComplianceRow } from './compliance-row.tsx'
import { VersionPicker } from './version-picker.tsx'
import layers from './assets/icon-layers.svg'
import send from './assets/component-send.svg'
import previewSend from './assets/component-send-preview.svg'
import focus from './assets/component-focus.svg'
import book from './assets/icon-book-open.svg'
import eye from './assets/eye.svg'

export type FoundationRelease = ReturnType<typeof publishedFoundationState>
export type PreviewMode = 'light' | 'dark'

export function EditorPanel({ title, badge, children, className }: {
  title: string; badge?: ReactNode; children: ReactNode; className?: string
}) {
  return <PalettePanel title={title} action={badge !== undefined && <span className="setup-badge">{badge}</span>}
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

export function ComponentEditorRow({ title, detail, badge, selected, onSelect, part }: {
  title: string; detail?: string | undefined; badge?: string; selected: boolean; onSelect: () => void; part?: string
}) {
  const icon = part && partIcons[part]
  return <button type="button" className="component-editor-row" aria-pressed={selected} data-part={Boolean(part)} onClick={onSelect}>
    {icon && <span className="component-part-icon" aria-hidden="true" style={{ '--part-icon': 'url("' + icon + '")' } as CSSProperties} />}
    <strong>{title}</strong>{badge && <span className="setup-badge">{badge}</span>}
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

export function ComponentSpecimen({ version, cell, release, mode, compact = false }: {
  version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode; compact?: boolean
}) {
  const settings = openComponent(version)
  const current = selectedComponentVersion(version, cell)
  const foundations = release.project.foundations
  const values = resolvedComponentBindings(current, foundations, release.bindings, mode)
  const styles = Object.fromEntries(Object.entries(current.structure.styles).map(([name, property]) => [name, values[property]])) as CSSProperties
  const shadow = current.properties[current.structure.styles.boxShadow ?? '']
  if (mode === 'dark' && shadow?.kind === 'elevation') {
    const dark = release.darkElevation[shadow.token]
    if (dark) Object.assign(styles, dark)
  }
  if (cell.state.toLowerCase() === 'focus') styles.outlineColor = String(values.focus ?? styles.outlineColor ?? '')
  const iconChoice = typeof values.icon === 'string' ? foundations.icons?.[values.icon] : undefined
  const iconDetails = typeof values.icon === 'string' ? release.project.iconDetails?.[values.icon] : undefined
  const originalSize = Number.parseFloat(String(values.iconSize ?? '18')) || 18
  const iconSize = iconDetails?.sizeOverrides?.[originalSize] ?? originalSize
  const icon = values.showIcon === 'true' && settings.parts.find(part => part.id === 'icon')?.status !== 'na' &&
    <span className="component-specimen-icon" aria-hidden="true" style={{
      '--part-icon': 'url("' + (iconChoice ? 'data:image/svg+xml,' + encodeURIComponent(iconChoice) : previewSend) + '")',
      width: iconSize, height: iconSize, ...(values.iconColour ? { color: values.iconColour } : {}),
    } as CSSProperties} />
  const title = values[current.structure.content ?? ''] ?? 'Component'
  return <span className="component-specimen" style={styles} data-compact={compact} data-state={cell.state.toLowerCase()}
    data-type={settings.type} data-size={cell.size}>
    {settings.iconPosition !== 'Trailing' && icon}{title}{settings.iconPosition && settings.iconPosition !== 'Leading' && icon}
  </span>
}

export function VariantMatrix({ title, version, cell, release, mode, checks, onSelect, onAdd, criterion }: {
  title: string; version: ComponentVersion; cell: ComponentCell; release: FoundationRelease; mode: PreviewMode
  checks: ReadonlyMap<string, readonly ComponentCheck[]>; onSelect: (cell: ComponentCell) => void
  onAdd?: (axis: 'variants' | 'sizes' | 'states') => void; criterion?: string
}) {
  const settings = openComponent(version)
  return <EditorPanel title={title} badge={settings.variants.length * settings.states.length + ' of ' +
      settings.variants.length * settings.states.length * settings.sizes.length} className="component-matrix-panel">
    <div className="component-matrix-controls">
      <EditorOptionGroup label="Size" options={settings.sizes} value={cell.size} onChange={size => onSelect({ ...cell, size })} />
      {onAdd && <button type="button" className="doc-add" onClick={() => onAdd('sizes')}>+ Add size</button>}
    </div>
    <div className="component-matrix-scroll"><table className="component-matrix">
      <thead><tr><td></td>{settings.variants.map(name => <th key={name} scope="col">{name}</th>)}
        {onAdd && <th scope="col"><button type="button" className="component-add-cell" onClick={() => onAdd('variants')}>+ Add variant</button></th>}</tr></thead>
      <tbody>{settings.states.map(state => <tr key={state}><th scope="row">{state}</th>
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

export function ComponentChecksList({ checks }: { checks: readonly ComponentCheck[] }) {
  return <ul className="semantic-compliance-list">{checks.map(check =>
    <ComplianceRow key={check.id} check={check.label} result={check.result} value={check.value} size="compact" />)}</ul>
}

export function ComponentVersionField({ versions, selected, onSelect }: {
  versions: readonly ComponentVersion[]; selected: string; onSelect: (id: string) => void
}) {
  return <VersionPicker label="Version" selected={selected} onChange={onSelect}
    versions={versions.length ? versions.map(version => ({ id: version.id,
      label: `v${version.number} · ${version.publishedAt ? 'Published' : 'Saved'}` })) : [{ id: '', label: 'No versions · New' }]} />
}

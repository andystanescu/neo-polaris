import { useState, type FormEvent } from 'react'
import type { TypographyToken } from '../domain/foundations.ts'
import { typeStyleIds, typeStyleName, typeFamily, typeCategory, typographyLineRatio, typographyRoles,
  type StyleSettings, type TypeCategory, type TypographyDesign, type TypographyRole } from '../domain/typography.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { NumberInput, SelectInput, TextInput } from './form-fields.tsx'
import { RoleChip, TypographyDialog, TypographySample } from './typography-components.tsx'
import plus from './assets/icon-plus.svg'

const sampleText: Record<string, string> = {
  display: 'Canonical by design', heading: 'Version history', body: 'Restore loads into the workspace and still needs a save.',
  label: 'Save version', overline: 'PREVIEW', code: 'var(--polaris-color-bg-brand)', caption: 'Saved to the workspace.',
}
const headings = ['Component library', 'Usage guidelines', 'Version history', 'Recovery points', 'Dependency details']

export function typographySampleText(design: TypographyDesign, id: string) {
  const category = typeCategory(design, id).id
  const level = /^h([1-5])$/i.exec(typeStyleName(design, id))
  return (level && headings[Number(level[1]) - 1]) || sampleText[category] || 'The quick brown fox jumps over the lazy dog.'
}

export function typographyMetric(design: TypographyDesign, id: string) {
  const style = design.styles[id]
  if (!style) return ''
  const tracking = style.letterSpacing === undefined ? undefined : style.letterSpacing + (design.settings.styleSettings[id]?.trackingUnit ?? 'px')
  const height = style.lineHeight === undefined ? '—' : style.lineHeightUnit || !style.fontSize ? style.lineHeight : Math.round(style.lineHeight * style.fontSize * 10) / 10
  return [[typeFamily(design, id)?.name ?? 'No family', style.fontWeight].filter(Boolean).join(' '),
    style.fontSize === undefined && style.lineHeight === undefined ? '' : (style.fontSize ?? '—') + '/' + height, tracking].filter(Boolean).join(' · ')
}

const initialCategories = ['display', 'heading', 'body', 'caption']

export function TypographyStyles({ design, saved, selected, selectedFamily, onSelect, onChange }: {
  design: TypographyDesign; saved: TypographyDesign; selected: string | undefined; selectedFamily: string | undefined
  onSelect: (id: string) => void; onChange: (next: TypographyDesign) => void
}) {
  const [open, setOpen] = useState(() => new Set([...initialCategories, ...(selected ? [typeCategory(design, selected).id] : [])]))
  const [categoryDialog, setCategoryDialog] = useState<TypeCategory | 'new'>()
  const [error, setError] = useState('')
  const { categories, roles } = design.settings

  function toggleCategory(id: string) {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOpen(next)
  }

  function addStyle(category: TypeCategory) {
    const slug = category.id
    let suffix = 1
    while (Object.hasOwn(design.styles, slug + '.style-' + suffix)) suffix++
    const id = slug + '.style-' + suffix
    onChange({ styles: { ...design.styles, [id]: { fontWeight: 400, fontSize: 12, lineHeight: 16, lineHeightUnit: 'px' } },
      settings: { ...design.settings, styleSettings: { ...design.settings.styleSettings, [id]: { category: slug, name: 'New style' } } } })
    setOpen(previous => new Set(previous).add(slug))
    onSelect(id)
  }

  function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!categoryDialog) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const role = form.get('role') as TypographyRole
    const id = categoryDialog === 'new' ? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : categoryDialog.id
    if (!id || !name || (categoryDialog === 'new' && categories.some(category => category.id === id))) {
      setError('Enter a unique category name.')
      return
    }
    const category = { id, name, role }
    onChange({ ...design, settings: { ...design.settings, categories: categoryDialog === 'new'
      ? [...categories, category] : categories.map(item => item.id === id ? category : item) } })
    setOpen(previous => new Set(previous).add(id))
    setCategoryDialog(undefined)
  }

  return <section className="onboarding-panel type-styles" aria-labelledby="typography-styles-heading">
    <header className="type-panel-heading">
      <div><h2 id="typography-styles-heading">Type styles</h2><p className="type-note">{categories.length} categories · {Object.keys(design.styles).length} styles</p></div>
      <button type="button" className="onboarding-button" onClick={() => { setError(''); setCategoryDialog('new') }}>
        <img src={plus} width="16" height="16" alt="" />Add category</button>
    </header>
    {categories.map(category => {
      const ids = typeStyleIds(design, category)
      const expanded = open.has(category.id)
      const highlighted = !!selectedFamily && (roles[category.role] === selectedFamily || ids.some(id => typeFamily(design, id)?.name === selectedFamily))
      const rowId = 'type-category-' + category.id
      return <section className="type-category" key={category.id} aria-label={category.name} data-highlighted={highlighted}>
        <header className="type-category-header">
          <button type="button" className="type-category-toggle" aria-expanded={expanded} aria-controls={rowId} onClick={() => toggleCategory(category.id)}>
            <span className="type-chevron" aria-hidden="true" /><strong>{category.name}</strong><span className="setup-badge">{ids.length}</span>
          </button>
          <button type="button" className="type-category-role" aria-label={'Edit ' + category.name + ' category'}
            onClick={() => { setError(''); setCategoryDialog(category) }}>{roles[category.role] ?? 'No family'} · {category.role}</button>
          <button type="button" className="type-text-action" aria-label={'Add style to ' + category.name} onClick={() => addStyle(category)}>
            <span aria-hidden="true">+</span> Add style</button>
        </header>
        <div id={rowId} hidden={!expanded}>
          {ids.length > 0 ? <ul className="type-style-list">{ids.map(id => <li key={id}>
            <button type="button" className="type-style-row" aria-pressed={selected === id} data-search-target={encodeURIComponent(id)} onClick={() => onSelect(id)}>
              <TypographySample design={design} id={id}>{typographySampleText(design, id)}</TypographySample>
              <span className="type-style-meta"><strong>{typeStyleName(design, id)}</strong><code>{typographyMetric(design, id)}</code>
                {saved.styles[id] && typeFamily(saved, id)?.name !== typeFamily(design, id)?.name && <span className="setup-badge">Family changed</span>}
                {design.settings.styleSettings[id]?.previousWeight !== undefined && <span className="setup-badge" data-warning="true">Review weight</span>}</span>
            </button>
          </li>)}</ul> : <div className="type-empty"><strong>No styles yet</strong><p className="type-note">Add the first style to define this category.</p></div>}
        </div>
      </section>
    })}
    {categoryDialog && <TypographyDialog title={categoryDialog === 'new' ? 'Add category' : 'Edit ' + categoryDialog.name} onClose={() => setCategoryDialog(undefined)}>
      <form className="type-edit-family" onSubmit={saveCategory}>
        <TextInput label="Category name" name="name" required defaultValue={categoryDialog === 'new' ? '' : categoryDialog.name} error={error || undefined} />
        <SelectInput label="Family role" name="role" defaultValue={categoryDialog === 'new' ? 'Secondary' : categoryDialog.role}>
          {typographyRoles.map(role => <option key={role}>{role}</option>)}</SelectInput>
        <footer className="type-dialog-actions">
          <button type="button" className="onboarding-button" onClick={() => setCategoryDialog(undefined)}>Cancel</button>
          <button type="submit" className="onboarding-button" data-primary="true">{categoryDialog === 'new' ? 'Add category' : 'Update category'}</button>
        </footer>
      </form>
    </TypographyDialog>}
  </section>
}

const metrics = [
  { key: 'fontSize', label: 'Size', unit: 'px', min: 0 },
  { key: 'lineHeight', label: 'Line height', unit: 'px', min: 0 },
  { key: 'letterSpacing', label: 'Tracking', unit: 'px' },
] as const

export function TypographyStyleEditor({ design, id, onChange }: {
  design: TypographyDesign; id: string | undefined; onChange: (next: TypographyDesign) => void
}) {
  const style = id ? design.styles[id] : undefined
  if (!style || id === undefined) return <section id="typography-style-editor" tabIndex={-1} className="onboarding-panel type-style-editor">
    <h2>Style editor</h2><p className="type-note">Select or add a type style to edit its values.</p></section>
  const category = typeCategory(design, id)
  const family = typeFamily(design, id)
  const meta = design.settings.styleSettings[id] ?? { category: category.id }
  const ratio = typographyLineRatio(style)
  const minimum = category.id === 'body' ? 1.4 : 1.2
  function updateStyle(next: TypographyToken, metadata: StyleSettings) {
    onChange({ styles: { ...design.styles, [id!]: next },
      settings: { ...design.settings, styleSettings: { ...design.settings.styleSettings, [id!]: metadata } } })
  }
  const weightOptions = [...new Set([...(style.fontWeight === undefined ? [] : [style.fontWeight]), ...(family?.weights.length ? family.weights : [100, 200, 300, 400, 500, 600, 700, 800, 900])])].sort((left, right) => left - right)
  return <section id="typography-style-editor" tabIndex={-1} className="onboarding-panel type-style-editor" aria-label="Style editor">
    <header><h2>{category.name} / {typeStyleName(design, id)}</h2>
      <p className="type-note">{meta.family ? 'Family override' : 'Follows the ' + category.role + ' role'}</p></header>
    <TextInput label="Name" error={undefined} value={meta.name ?? typeStyleName(design, id)}
      onChange={event => updateStyle(style, { ...meta, name: event.currentTarget.value })} />
    <SelectInput label="Family" value={meta.family ?? ''} onChange={event => {
      const { family: _family, ...metadata } = meta
      const name = event.currentTarget.value
      updateStyle(style, name ? { ...metadata, family: name } : metadata)
    }}>
      <option value="">{category.role} role · {design.settings.roles[category.role] ?? 'No family'}</option>
      {design.settings.families.map(item => <option key={item.name}>{item.name}</option>)}
    </SelectInput>
    <SelectInput label="Weight" value={style.fontWeight ?? ''} onChange={event => {
      const { fontWeight: _weight, ...next } = style
      const { previousWeight: _previousWeight, ...metadata } = meta
      const value = event.currentTarget.value
      updateStyle(value ? { ...next, fontWeight: Number(value) } : next, metadata)
    }}><option value="">Default weight</option>{weightOptions.map(value => <option key={value} value={value}>{value}</option>)}</SelectInput>
    <div className="type-editor-metrics">{metrics.map(metric => <NumberInput key={metric.key}
      label={metric.label} min={'min' in metric ? metric.min : undefined} step="any" error={undefined}
      unit={metric.key === 'lineHeight' && !style.lineHeightUnit && style.lineHeight !== undefined ? '×'
        : metric.key === 'letterSpacing' && meta.trackingUnit ? '%' : metric.unit}
      value={style[metric.key] ?? ''} onChange={event => {
        const { value, valueAsNumber } = event.currentTarget
        const next = { ...style }
        if (value && Number.isFinite(valueAsNumber) && (!('min' in metric) || valueAsNumber >= metric.min)) {
          next[metric.key] = valueAsNumber
          if (metric.key === 'lineHeight' && style.lineHeight === undefined) next.lineHeightUnit = 'px'
        } else if (!value) {
          delete next[metric.key]
          if (metric.key === 'lineHeight') delete next.lineHeightUnit
        }
        updateStyle(next, meta)
      }} />)}
      <NumberInput label="Paragraph gap" unit="px" min={0} step="any" error={undefined} value={meta.paragraphGap ?? ''}
        onChange={event => {
          const { paragraphGap: _gap, ...metadata } = meta
          const gap = event.currentTarget.valueAsNumber
          if (!event.currentTarget.value) updateStyle(style, metadata)
          else if (Number.isFinite(gap) && gap >= 0) updateStyle(style, { ...metadata, paragraphGap: gap })
        }} />
    </div>
    <div className="type-editor-preview"><small>Preview</small>
      <TypographySample design={design} id={id}>{typographySampleText(design, id)}</TypographySample>
      <p className="type-note" style={{ marginBlockStart: meta.paragraphGap }}>The selected style follows its family, weight and spacing.</p>
    </div>
    <div><h3>Checks</h3><ul className="type-compliance">
      <ComplianceRow size="compact" result={family ? 'pass' : 'warning'} check="Family assigned" value={family?.name ?? 'Missing'} />
      <ComplianceRow size="compact" result={ratio === undefined ? 'pending' : ratio >= minimum ? 'pass' : 'warning'}
        check={'Line height ≥ ' + minimum + '× size'} value={ratio?.toFixed(2) ?? '—'} />
      <ComplianceRow size="compact" result={style.fontSize === undefined ? 'pending' : style.fontSize >= 12 ? 'pass' : 'warning'}
        check="Size at least 12px" value={style.fontSize === undefined ? '—' : style.fontSize + 'px'} />
      {meta.previousWeight !== undefined && <ComplianceRow size="compact" result="warning" check={'Weight changed from ' + meta.previousWeight + ' to ' + style.fontWeight}
        action={<button className="type-text-action" type="button" onClick={() => {
          const { previousWeight: _weight, ...metadata } = meta
          updateStyle(style, metadata)
        }}>Mark reviewed</button>} />}
    </ul></div>
    <p className="type-note"><RoleChip role={category.role} /></p>
  </section>
}

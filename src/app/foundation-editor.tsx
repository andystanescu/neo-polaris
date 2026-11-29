import { useState, type FormEvent } from 'react'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { SaveWorkspace } from './preview-session.ts'
import { describeTypography, type FoundationValue } from '../domain/foundations.ts'
import { categoryNames, type Category } from '../domain/catalogue.ts'
import { TextInput, NumberInput } from './form-fields.tsx'
import { OptionChip } from './option-chip.tsx'
import { IconButton } from './icon-button.tsx'
import search from './assets/icon-search.svg'

type EditableCategory = Exclude<Category, 'colours'>

const prefixes = {
  spacing: 'spacing.', sizes: 'size.', radii: 'radius.', breakpoints: 'breakpoint.',
  elevation: '', typography: '', icons: '',
} satisfies Record<EditableCategory, string>

function Preview({ category, value }: { category: EditableCategory; value: FoundationValue }) {
  if (category === 'icons' && typeof value === 'string') {
    return <img alt="" width="32" height="32" src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(value)} />
  }
  if (category === 'elevation' && typeof value === 'string') {
    return <span className="foundation-shadow-preview" style={{ boxShadow: value }} aria-hidden="true" />
  }
  if (typeof value === 'object') {
    return <><span style={{ fontFamily: value.fontFamily, fontSize: value.fontSize, fontWeight: value.fontWeight,
      fontStyle: value.fontStyle, letterSpacing: value.letterSpacing,
      lineHeight: value.lineHeightUnit && value.lineHeight !== undefined ? value.lineHeight + 'px' : value.lineHeight }}>Aa</span>
      <code>{describeTypography(value)}</code></>
  }
  if (typeof value === 'number') {
    return <><code>{value}px</code>{category === 'radii' && <span className="foundation-radius-preview" style={{ borderRadius: value }} aria-hidden="true" />}</>
  }
  return <code>{value}</code>
}

export function FoundationEditor({ workspace, category, onSave }: {
  workspace: WorkspaceDraft; category: EditableCategory; onSave: SaveWorkspace
}) {
  const [editing, setEditing] = useState<string>()
  const [query, setQuery] = useState('')
  const [showUsage, setShowUsage] = useState(false)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const values: Readonly<Partial<Record<string, FoundationValue>>> = workspace.project.foundations[category] ?? {}
  const entries = Object.keys(values).filter(name => name.toLowerCase().includes(query.trim().toLowerCase()))
  const previous = editing ? values[editing] : undefined
  const numeric = category === 'spacing' || category === 'sizes' || category === 'radii' || category === 'breakpoints'

  function usageCount(token: string) {
    return Object.values(workspace.project.versions).filter(version => version &&
      (Object.values(version.properties).some(property => property.kind === category && 'token' in property && property.token === token) ||
        (version.kind !== 'component' && version.regions.some(region =>
          category === 'spacing' ? region.base.gap === token || region.responsive.some(rule => rule.gap === token) :
            category === 'breakpoints' && region.responsive.some(rule => rule.from === token))))).length
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const token = editing || (name.startsWith(prefixes[category]) ? name : prefixes[category] + name)
    if (!editing && (!name || Object.hasOwn(values, token))) {
      setError('Enter a unique token name.')
      return
    }
    const value = String(form.get('value') ?? '').trim()
    let next: FoundationValue = value
    if (numeric) {
      next = Number(value)
      if (!value || !Number.isFinite(next) || next < 0) { setError('Enter a non-negative number.'); return }
    } else if (category === 'typography') {
      const typography = { ...(typeof previous === 'object' ? previous : {}) }
      for (const field of ['fontSize', 'lineHeight', 'fontWeight', 'letterSpacing'] as const) {
        const metric = String(form.get(field) ?? '').trim()
        if (metric) typography[field] = Number(metric)
        else delete typography[field]
      }
      if (value) typography.fontFamily = value
      else delete typography.fontFamily
      if (typography.lineHeight === undefined) delete typography.lineHeightUnit
      if (!Object.keys(typography).length) { setError('Enter at least one typography value.'); return }
      next = typography
    } else if (category === 'elevation' && (!value || !CSS.supports('box-shadow', value))) {
      setError('Enter valid CSS shadow layers, such as 0 4px 12px #0003.')
      return
    } else if (category === 'icons') {
      const file = form.get('icon')
      if (!(file instanceof File) || !file.size) { setError('Choose an SVG file.'); return }
      setReading(true)
      try {
        next = await file.text()
        const root = new DOMParser().parseFromString(next, 'image/svg+xml').documentElement
        if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error()
      } catch {
        setError('Choose a valid SVG file.')
        return
      } finally { setReading(false) }
    }
    onSave({ ...workspace, project: { ...workspace.project, foundations: {
      ...workspace.project.foundations, [category]: { ...values, [token]: next },
    } } }, 'Foundation token saved')
    setEditing(undefined)
    setError('')
  }

  return <section className="onboarding-panel reuse-editor">
    <div className="reuse-filter">
      <TextInput label={`Search ${categoryNames[category].toLowerCase()}`} type="search" value={query}
        onChange={event => setQuery(event.currentTarget.value)} error={undefined} />
      <IconButton label="Clear search" disabled={!query} disabledReason="The search is empty." onClick={() => setQuery('')}>
        <img src={search} alt="" width="18" height="18" />
      </IconButton>
      <OptionChip label="Show usage" selected={showUsage} onSelect={() => setShowUsage(!showUsage)} />
    </div>
    {entries.length ? <dl className="workspace-tokens">{entries.map(name => {
      const value = values[name]
      if (value === undefined) return null
      return <div key={name} data-search-target={encodeURIComponent(name)} tabIndex={-1}>
        <dt>{name}</dt><dd className="foundation-value"><Preview category={category} value={value} />
          {showUsage && <small>{usageCount(name)} version references</small>}
          <button className="onboarding-button" type="button" onClick={() => { setEditing(name); setError('') }}>Edit</button>
        </dd>
      </div>
    })}</dl> : <p>{query ? 'No matching entries.' : 'No entries yet.'}</p>}
    {editing === undefined ? <button className="onboarding-button" type="button"
      onClick={() => { setEditing(''); setError('') }}>Add token</button> : <form className="reuse-form" key={editing} onSubmit={save}>
      <TextInput label="Token name" name="name" defaultValue={editing} readOnly={Boolean(editing)} required error={undefined} autoFocus />
      {numeric ? <NumberInput name="value" label="Value" unit="px" min={0} step="any"
        defaultValue={typeof previous === 'number' ? previous : ''} required error={undefined} />
        : category === 'typography' ? <>
          <TextInput label="Font family" name="value" defaultValue={typeof previous === 'object' ? previous.fontFamily : ''} error={undefined} />
          <NumberInput label="Font size" name="fontSize" min={0} step="any" unit="px" defaultValue={typeof previous === 'object' ? previous.fontSize : ''} error={undefined} />
          <NumberInput label="Font weight" name="fontWeight" min={1} max={1000} step="any" defaultValue={typeof previous === 'object' ? previous.fontWeight : ''} error={undefined} />
          <NumberInput label="Line height" name="lineHeight" min={0} step="any" {...(typeof previous === 'object' && previous.lineHeightUnit ? { unit: 'px' } : {})}
            defaultValue={typeof previous === 'object' ? previous.lineHeight : ''} error={undefined} />
          <NumberInput label="Letter spacing" name="letterSpacing" step="any" unit="px" defaultValue={typeof previous === 'object' ? previous.letterSpacing : ''} error={undefined} />
        </> : category === 'icons' ?
          <TextInput label="SVG icon" name="icon" type="file" accept=".svg,image/svg+xml" required error={undefined} /> :
          <TextInput label="Shadow layers" name="value" defaultValue={typeof previous === 'string' ? previous : ''}
            helper="Separate multiple CSS shadows with commas." required error={undefined} />}
      {error && <p role="alert">{error}</p>}
      <button className="onboarding-button" type="button" onClick={() => setEditing(undefined)}>Cancel</button>
      <button className="onboarding-button" data-primary="true" type="submit" disabled={reading}>Save token</button>
    </form>}
  </section>
}

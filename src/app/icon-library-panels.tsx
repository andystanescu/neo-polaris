import { useState, type ReactNode } from 'react'
import { defaultIconDetails, iconCategories, iconColourRoles, iconNamePattern, iconSizes, iconUsageByEntity, type IconCategory, type IconDetails,
  type IconRules, type IconSettings } from '../domain/icon-library.ts'
import { PaletteList, PaletteOption } from './palette-panel.tsx'
import { TextArea, TextInput, SelectInput } from './form-fields.tsx'
import { FilterTag } from './filter-tag.tsx'
import { Switch } from './switch.tsx'
import { IconChecks, FileUpload, IconDrawingOverrides, IconGlyph, IconIssues, IconKeyline, IconPanel, IconTile, type IconIssue } from './icon-library-components.tsx'
import { issueCount, type IconAuditEntry } from './icon-library-audits.tsx'
import { previewIconAtSize } from './icon-svg.ts'

type ImportSection = (grid: ReactNode) => ReactNode
type Filter = 'unused' | 'layout' | 'fix' | 'name'
const filterLabels: Record<Filter, string> = { unused: 'Not used anywhere', layout: 'Only in page layouts', fix: 'Needs fixing', name: 'Missing default name' }

export function IconLibraryPanels({ entries, selected, settings, onSelect, onDetails, onRename, onFiles, busy, review, onFix, newIcons, colours }: {
  entries: readonly IconAuditEntry[]; selected: IconAuditEntry | undefined; settings: IconSettings;
  onSelect: (name: string) => void; onDetails: (name: string, details: IconDetails) => void; onRename: (name: string, next: string) => string | undefined
  onFiles: (files: readonly File[]) => void; busy: boolean; review?: ImportSection | undefined
  onFix: (entry: IconAuditEntry) => void; newIcons: ReadonlySet<string>; colours: Readonly<Record<string, string | undefined>>
}) {
  const [category, setCategory] = useState<IconCategory | 'All icons'>('All icons')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filter[]>([])
  const categoryOf = (name: string) => settings.details[name]?.category ?? defaultIconDetails(name).category
  const predicates: Record<Filter, (entry: IconAuditEntry) => boolean> = {
    unused: entry => !entry.uses.length, layout: entry => entry.uses.length > 0 && entry.uses.every(use => use.kind === 'layout'),
    fix: entry => issueCount(entry) > 0, name: entry => entry.nameStatus === 'missing',
  }
  const counts = Object.fromEntries(Object.entries(predicates).map(([id, matches]) => [id, entries.filter(matches).length]))
  const visible = entries.filter(entry => (category === 'All icons' || category === categoryOf(entry.name)) &&
    filters.every(filter => predicates[filter](entry)) && [entry.name, ...(settings.details[entry.name]?.tags ?? [])]
      .some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  const issue = (id: Filter, title: string, detail: string, suggestion: string, action: string): IconIssue =>
    ({ id, title, detail, suggestion, action, onClick: () => {
      setFilters([id]); setQuery(''); setCategory('All icons')
      const next = entries.find(predicates[id])
      if (next) onSelect(next.name)
    } })
  const issues = [
    ...(counts.fix ? [issue('fix', counts.fix + ' icons need attention', 'Drawing rules keep icons consistent across controls.',
      'Select an icon to review its drawing checks and fixes.', 'Show ' + counts.fix)] : []),
    ...(counts.name ? [issue('name', counts.name === 1 ? '1 icon has no default accessible name' : counts.name + ' icons have no default accessible name',
      'A meaningful icon used on its own needs a name.', 'Add a screen reader name to provide a default.', 'Review names')] : []),
  ]
  const tiles = !visible.length ? <p className="icon-muted">{entries.length ? 'No icons match these filters.' : 'Add SVG or icon JSON files to start your icon library.'}</p>
    : iconCategories.map(group => {
      const icons = visible.filter(entry => categoryOf(entry.name) === group)
      return icons.length > 0 && <section className="icon-tile-group" key={group}>
        <h3>{group} <small>{icons.length}</small></h3>
        <div className="icon-tile-grid">{icons.map(entry => {
          const count = iconUsageByEntity(entry.uses).size
          return <IconTile key={entry.name} {...entry}
            status={newIcons.has(entry.name) ? 'New' : issueCount(entry) ? 'Needs fix' : count ? count + (count === 1 ? ' use' : ' uses') : 'Unused'}
            selected={entry === selected} onSelect={() => onSelect(entry.name)} />
        })}</div>
      </section>
    })
  return <div className="icons-layout">
    <IconPanel title="Categories">
      <TextInput label="Search icons" hideLabel type="search" placeholder={'Search ' + entries.length + ' icons'} error={undefined} value={query}
        onChange={event => setQuery(event.currentTarget.value)} />
      <span id="icon-categories" className="sr-only">Icon categories</span>
      <PaletteList labelledBy="icon-categories" className="icon-categories">
        {(['All icons', ...iconCategories] as const).map(group => <PaletteOption key={group} name={group}
          detail={(group === 'All icons' ? entries.length : entries.filter(entry => categoryOf(entry.name) === group).length) + ' icons'}
          selected={category === group} focused={category === group} onSelect={() => setCategory(group)} />)}
      </PaletteList>
      <h3>Show only</h3><div className="icon-filter-checks">{Object.keys(filterLabels).map(key => {
        const id = key as Filter
        return <label key={id}><input type="checkbox" checked={filters.includes(id)}
          onChange={event => setFilters(event.currentTarget.checked ? [...filters, id] : filters.filter(value => value !== id))} />
          {filterLabels[id]} ({counts[id]})</label>
      })}</div>
      <p className="icon-muted">Use the same icon grid and drawing rules across controls.</p>
    </IconPanel>
    {review ? review(tiles) : <>
      <IconPanel title={category} badge={visible.length}>
        <IconIssues issues={issues} /><FileUpload onFiles={onFiles} busy={busy} accept=".svg,image/svg+xml,.json,application/json"
          title="Drop SVG or icon JSON files here" hint="Icons are checked against the Style rules. Review the results before adding them to the library." />{tiles}
      </IconPanel>
      {selected ? <IconInspector key={selected.name} entry={selected} details={settings.details[selected.name] ?? defaultIconDetails(selected.name)}
        rules={settings.rules} onDetails={details => onDetails(selected.name, details)} onRename={next => onRename(selected.name, next)}
        colours={colours} onFix={() => onFix(selected)} />
        : <IconPanel title="Icon editor"><p className="icon-muted">Select an icon to see its details, safe area and sizes.</p></IconPanel>}
    </>}
  </div>
}

function IconInspector({ entry, details, rules, colours, onDetails, onRename, onFix }: {
  entry: IconAuditEntry; details: IconDetails; rules: IconRules; colours: Readonly<Record<string, string | undefined>>
  onDetails: (details: IconDetails) => void; onRename: (name: string) => string | undefined; onFix: () => void
}) {
  const [name, setName] = useState(entry.name)
  const [error, setError] = useState<string>()
  const [tag, setTag] = useState<string>()
  const [preview, setPreview] = useState('default')
  const items = [...iconUsageByEntity(entry.uses).values()].map(group => group[0]!)
  const warning = entry.audit.checks.find(check => check.result === 'fail') ?? entry.audit.checks.find(check => check.result === 'warning')
  const tone = (role: string) => colours['colour.icon.' + role] ?? colours['colour.icon/' + role] ?? 'var(--polaris-color-text-' +
    (role === 'default' ? 'primary' : role) + ', var(--polaris-color-text-primary))'
  return <IconPanel title={entry.name} badge={warning ? issueCount(entry) + ' to fix' : 'OK'}>
    {warning && <div className="icon-alert"><strong>{warning.label}</strong><p>{warning.value}</p>
      {entry.audit.checks.some(check => check.fix) && <button type="button" className="onboarding-button" onClick={onFix}>Apply fixes to this icon</button>}</div>}
    <form className="icon-name-form" onSubmit={event => {
      event.preventDefault()
      setError(!iconNamePattern.test(name) ? 'Use lowercase letters and dashes.' : onRename(name))
    }}>
      <TextInput label="Name" value={name} error={error} helper="Use lowercase letters and dashes, such as arrow-left."
        onChange={event => { setName(event.currentTarget.value); setError(undefined) }} />
      {name !== entry.name && <button type="submit" className="onboarding-button">Rename icon</button>}
    </form>
    <SelectInput label="Category" value={details.category} onChange={event => onDetails({ ...details, category: event.currentTarget.value as IconCategory })}>
      {iconCategories.map(category => <option key={category}>{category}</option>)}
    </SelectInput>
    <h3>Tags</h3>
    <div className="icon-button-row">{details.tags.map(value => <FilterTag key={value} label={value} selected
      onClick={() => onDetails({ ...details, tags: details.tags.filter(tag => tag !== value) })} />)}
      {tag === undefined && <button type="button" className="onboarding-button" onClick={() => setTag('')}>+ Add tag</button>}
    </div>
    {tag !== undefined && <form className="icon-name-form" onSubmit={event => {
      event.preventDefault()
      const value = tag.trim()
      if (value) onDetails({ ...details, tags: [...new Set([...details.tags, value])] })
      setTag(undefined)
    }}>
      <TextInput label="New tag" value={tag} error={undefined} onChange={event => setTag(event.currentTarget.value)} />
      <button type="submit" className="onboarding-button">Add</button>
    </form>}
    <h3>Does it fit the grid?</h3><IconKeyline svg={entry.svg} canvas={entry.canvas} margin={entry.margin} />
    <h3>At the sizes components use</h3>
    <div className="icon-size-samples">{iconSizes.map(size => <div key={size}>
      <IconGlyph svg={previewIconAtSize(entry.svg, size, entry.smaller === 'keep')} size={size} tone={tone(preview)} /><small>{size}</small></div>)}</div>
    <SelectInput label="Preview colour" value={preview} onChange={event => setPreview(event.currentTarget.value)}>
      {iconColourRoles.map(role => <option value={role} key={role}>icon/{role}</option>)}
    </SelectInput>
    <div className="icon-button-row">{iconColourRoles.map(role => <button type="button" key={role} className="icon-colour-chip"
      aria-label={'Preview icon/' + role} aria-pressed={preview === role} onClick={() => setPreview(role)}>
      <IconGlyph svg={entry.svg} size={20} tone={tone(role)} /></button>)}</div>
    <p className="icon-muted">Preview colour changes only this preview. The receiving component chooses the icon colour.</p>
    <h3>Accessibility</h3><Switch label="Decorative" checked={details.decorative} onChange={decorative => onDetails({ ...details, decorative })} />
    {!details.decorative && <TextArea label="Name read by screen readers" rows={2} value={details.label}
      onChange={event => onDetails({ ...details, label: event.currentTarget.value })}
      helper="Used when the icon appears without a visible label." />}
    <IconDrawingOverrides name={entry.name} rules={rules} details={details} onChange={onDetails} />
    <h3>All checks</h3><IconChecks checks={entry.audit.checks} />
    <h3>Used by {items.length}</h3>
    <p className="icon-muted">{items.map(use => use.name).join(', ') || 'No recorded uses.'}</p>
  </IconPanel>
}

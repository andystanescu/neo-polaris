import { useState } from 'react'
import { defaultIconDetails, defaultIconRules, iconCanvasRange, iconLineCaps, iconLineJoins, iconLineLabels, iconMaxMargin, iconSizes, iconStrokeRange, iconUsageByEntity, type IconDetails, type IconPlacement, type IconRules } from '../domain/icon-library.ts'
import { entityAreas } from '../domain/catalogue.ts'
import { NumberInput, SelectInput, TextInput } from './form-fields.tsx'
import { EditorOptionGroup } from './component-editor-controls.tsx'
import { Switch } from './switch.tsx'
import { IconChecks, IconDataRow, IconDrawingOverrides, IconIssues, IconKeyline, IconPanel, IconUsageBar, IconUsageStat, KeylineShape, StrokeSamples, UsageActionRow, type IconIssue } from './icon-library-components.tsx'
import type { inspectIcon } from './icon-svg.ts'

export type IconAuditEntry = {
  name: string; svg: string; stroke: number; canvas: number; margin: number; smaller: IconRules['smaller']
  audit: ReturnType<typeof inspectIcon>; uses: readonly IconPlacement[]; nameStatus: IconPlacement['nameStatus']
}
export const issueCount = (entry: IconAuditEntry) => entry.audit.checks.filter(check => check.result === 'fail' || check.result === 'warning').length

function barCounts<T extends IconPlacement>(placements: readonly T[], labelFor: (placement: T) => string) {
  const groups = new Map<string, Set<string>>()
  for (const placement of placements) {
    const label = labelFor(placement)
    const group = groups.get(label) ?? new Set<string>()
    group.add(placement.entity)
    groups.set(label, group)
  }
  return [...groups].map(([label, group]) => [label, group.size] as const)
}

export function IconStylePanels({ rules, onRules, entries, selected, details, onDetails, onSelect, onLibrary, onFix, showAll, setShowAll, canUndo, onUndo }: {
  rules: IconRules; onRules: (rules: IconRules) => void; entries: readonly IconAuditEntry[]
  selected: IconAuditEntry | undefined; onSelect: (name: string) => void; onLibrary: (name: string) => void
  details: IconDetails | undefined; onDetails: (details: IconDetails) => void
  onFix: (entry: IconAuditEntry) => void; showAll: boolean; setShowAll: (show: boolean) => void; canUndo: boolean; onUndo: () => void
}) {
  const change = <K extends keyof IconRules>(key: K, value: IconRules[K]) => onRules({ ...rules, [key]: value })
  const failing = entries.filter(entry => entry.audit.checks.some(check => check.result === 'fail'))
  const outside = entries.filter(entry => entry.audit.checks.some(check => check.label === 'Inside the safe area' && check.result === 'warning'))
  const line = entries.filter(entry => entry.audit.checks.some(check => check.label === 'Line thickness' && check.result === 'warning'))
  const placements = entries.flatMap(entry => entry.uses)
  const scaled = iconUsageByEntity(placements.filter(use => use.scaled)).size
  const sorted = [...entries].sort((a, b) => Number(failing.includes(b)) - Number(failing.includes(a)) || issueCount(b) - issueCount(a))
  const issues: IconIssue[] = [
    ...(failing.length ? [{ id: 'rules', title: failing.length + ' icons break the drawing rules', detail: 'Canvas, fills or colours need attention.',
      suggestion: 'Open the first icon and review its individual checks.', action: 'Review', onClick: () => onSelect(failing[0]!.name) }] : []),
    ...(outside.length ? [{ id: 'margin', title: outside.length + ' icons cross the safe area', detail: 'Drawings that reach the edge may look bigger than other icons.',
      suggestion: 'Adjust the drawing to sit inside the dashed line.', action: 'Show', onClick: () => onSelect(outside[0]!.name) }] : []),
    ...(line.length ? [{ id: 'stroke', title: line.length + ' icons use a different line weight', detail: 'Icons should sit comfortably next to one another.',
      suggestion: 'Review the icon’s line thickness and apply its fixes.', action: 'Show', onClick: () => onSelect(line[0]!.name) }] : []),
    ...(scaled ? [{ id: 'scaled', title: scaled + (scaled === 1 ? ' item uses thinner lines' : ' items use thinner lines'), detail: 'Scaling a drawing can thin its lines.',
      suggestion: 'Review icon sizes where thinner lines appear.', action: 'Show', onClick: () => onLibrary(entries.find(entry => entry.uses.some(use => use.scaled))!.name) }] : []),
  ].slice(0, 3)
  const number = (key: 'canvas' | 'margin' | 'stroke', label: string, min: number, max: number, step = 1) =>
    <NumberInput label={label} min={min} max={max} step={step} unit="px" value={rules[key]} error={undefined}
      onValueChange={value => { if (value !== undefined && value >= min && value <= max) change(key, value) }} />
  return <div className="icons-layout">
    <IconPanel title="Drawing rules" badge="v1.0">
      <h3>Canvas and safe area</h3>{number('canvas', 'Canvas', iconCanvasRange.min, iconCanvasRange.max, iconCanvasRange.step)}
      {number('margin', 'Margin', 0, iconMaxMargin(rules.canvas))}
      <p className="icon-muted">Lines stay inside the {rules.canvas - rules.margin * 2} × {rules.canvas - rules.margin * 2} safe area.</p>
      <h3>Lines</h3>{number('stroke', 'Thickness', iconStrokeRange.min, iconStrokeRange.max, iconStrokeRange.step)}
      <p className="icon-muted">SVG strokes are centred on the path.</p>
      <h4>Line ends</h4><EditorOptionGroup label="Line ends" options={iconLineCaps} labels={iconLineLabels}
        value={rules.cap} onChange={value => change('cap', value)} />
      <h4>Where lines meet</h4><EditorOptionGroup label="Where lines meet" options={iconLineJoins} labels={iconLineLabels}
        value={rules.join} onChange={value => change('join', value)} />
      <h3>Default drawing style</h3><EditorOptionGroup label="Default drawing style" options={['outline', 'filled']} labels={{ outline: 'Outline', filled: 'Filled' }}
        value={rules.fill} onChange={value => change('fill', value)} />
      <h3>Below {rules.canvas}px</h3><SelectInput label="Line thickness at smaller sizes" value={rules.smaller}
        onChange={event => change('smaller', event.currentTarget.value as IconRules['smaller'])}>
        <option value="keep">Keep {rules.stroke}</option><option value="scale">Scale with size</option>
      </SelectInput>
      {canUndo && <button type="button" className="onboarding-button" onClick={onUndo}>Undo rule changes</button>}
      <p className="icon-muted">The default Polaris line is {defaultIconRules.stroke}px. Select an icon to override its drawing rules.</p>
    </IconPanel>
    <IconPanel title="Do the icons follow the rules?" badge={entries.length + ' icons'}>
      <IconIssues issues={issues} />
      <div className="icon-stats">
        <IconUsageStat value={entries.length - outside.length} label="Inside safe area" detail={outside.length + ' cross it'} />
        <IconUsageStat value={line.length} label="Line thickness" detail="Different from Style" />
        <IconUsageStat value={scaled} label="Items with scaled icons" detail="Lines can appear thinner" />
        <IconUsageStat value={failing.length} label="Rule failures" detail="Canvas, fills, colour or name" />
      </div>
      {entries.length ? <div className="icon-table-scroll"><table className="icon-data-table">
        <thead><tr>{['Icon', 'Size group', 'Margin', 'Status'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{(showAll ? sorted : sorted.slice(0, 10)).map(entry => <IconDataRow key={entry.name} {...entry}
          cells={[entry.audit.shape ?? '—', entry.audit.margin?.toFixed(1) ?? '—', <span className="icon-inline-status" data-warning={issueCount(entry) > 0}>{issueCount(entry) ? 'Fix' : 'OK'}</span>]}
          selected={entry === selected} onSelect={() => onSelect(entry.name)} />)}</tbody>
      </table></div> : <p className="icon-muted">Add SVG icons in Library to check the drawing rules.</p>}
      {sorted.length > 10 && <button type="button" className="doc-add" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer icons' : 'Show all ' + sorted.length}</button>}
      <h3>Size groups</h3>
      <div className="icon-shapes">{['Round', 'Square', 'Tall', 'Wide', 'Small mark'].map(shape => <KeylineShape key={shape} shape={shape}
        count={entries.filter(entry => entry.audit.shape === shape).length} />)}</div>
      <h3>How thick lines look inside components</h3>
      {placements.length ? barCounts(entries.flatMap(entry => entry.uses.map(use => ({ ...use, stroke: entry.stroke, canvas: entry.canvas }))), use =>
        (use.scaled ? use.stroke * use.size / use.canvas : use.stroke).toFixed(2) + ' px').map(([label, value]) =>
        <IconUsageBar key={label} label={label} value={value} total={iconUsageByEntity(placements).size} />)
        : <p className="icon-muted">Line thickness will appear here when components use these icons.</p>}
    </IconPanel>
    <IconPanel title={selected?.name ?? 'Icon checks'} badge={selected && issueCount(selected) + ' to fix'}>
      {selected ? <>
        <h3>Does it fit?</h3><IconKeyline svg={selected.svg} canvas={selected.canvas} margin={selected.margin} />
        <p className="icon-muted">The dashed line marks the safe area.</p>
        <IconDrawingOverrides name={selected.name} rules={rules} details={details ?? defaultIconDetails(selected.name)} onChange={onDetails} />
        {selected.audit.checks.some(check => check.fix) && <button type="button" className="onboarding-button" onClick={() => onFix(selected)}>Apply fixes to this icon</button>}
        <button type="button" className="onboarding-button" onClick={() => onLibrary(selected.name)}>Open in Library</button>
        <h3>All checks</h3><IconChecks checks={selected.audit.checks} />
        <h3>Below {selected.canvas}px</h3>
        <p className="icon-muted">{selected.smaller === 'keep' ? 'This icon keeps its line thickness.' : 'This icon scales its line thickness.'}</p>
        {(['keep', 'scale'] as const).map(mode => <StrokeSamples key={mode} svg={selected.svg} sizes={iconSizes.filter(size => [12, 16, 20, 24].includes(size))}
          canvas={selected.canvas} stroke={selected.stroke} mode={mode} />)}
      </> : <p className="icon-muted">Select an icon to inspect the grid, sizes and checks.</p>}
    </IconPanel>
  </div>
}

export function IconUsagePanels({ entries, selected, onSelect, onLibrary, onRetire, onResize, blocked, onCancelRetire, queued }: {
  entries: readonly IconAuditEntry[]; selected: IconAuditEntry | undefined; onSelect: (name: string) => void
  onLibrary: (name: string) => void; onRetire: (name: string) => void; onResize: (name: string) => void
  blocked: string | undefined; onCancelRetire: () => void
  queued: readonly { name: string; title: string; detail: string; onRemove: () => void }[]
}) {
  const [filter, setFilter] = useState('All icons')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('uses')
  const [where, setWhere] = useState('all')
  const [size, setSize] = useState('')
  const [expanded, setExpanded] = useState(false)
  const placements = entries.flatMap(entry => entry.uses)
  const itemCount = iconUsageByEntity(placements).size
  const offScale = iconUsageByEntity(placements.filter(use => ![16, 20, 24].includes(use.size))).size
  const fixed = iconUsageByEntity(placements.filter(use => use.colour !== 'Inherited' && !use.colour.startsWith('colour.'))).size
  const stateOnly = entries.filter(entry => entry.uses.length && entry.uses.every(use => use.state.toLowerCase() !== 'default'))
  const filters: Record<string, (entry: IconAuditEntry) => boolean> = {
    'All icons': () => true, 'In components': entry => entry.uses.some(use => use.kind === 'component'),
    'Only in patterns': entry => entry.uses.length > 0 && entry.uses.every(use => use.kind === 'pattern'),
    'Only in page layouts': entry => entry.uses.length > 0 && entry.uses.every(use => use.kind === 'layout'),
    'Not used anywhere': entry => !entry.uses.length, 'At 18px': entry => entry.uses.some(placement => placement.size === 18),
    'Only shown in some states': entry => stateOnly.includes(entry), 'Screen reader name to check': entry => entry.uses.some(use => use.nameStatus === 'missing'),
    'Missing default name': entry => entry.nameStatus === 'missing',
  }
  const itemCounts = new Map(entries.map(entry => [entry, iconUsageByEntity(entry.uses).size]))
  const filtered = entries.filter(entry => filters[filter]?.(entry) && entry.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!size || entry.uses.some(use => use.size === Number(size))) &&
    (where === 'all' || (where === 'unused' ? !entry.uses.length : entry.uses.some(use => use.kind === where))))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : itemCounts.get(b)! - itemCounts.get(a)! || a.name.localeCompare(b.name))
  const uses = selected?.uses ?? []
  const items = iconUsageByEntity(uses)
  const issue = (id: string, title: string, detail: string, suggestion: string, action: string): IconIssue =>
    ({ id, title, detail, suggestion, action: 'Review', onClick: () => setFilter(action) })
  const unnamed = iconUsageByEntity(placements.filter(use => use.nameStatus === 'missing')).size
  const count18 = iconUsageByEntity(placements.filter(use => use.size === 18)).size
  const issues: IconIssue[] = [
    ...(unnamed ? [issue('names', unnamed + (unnamed === 1 ? ' item may need an icon name' : ' items may need icon names'), 'An icon on its own needs an accessible name.',
      'Give the icon or its control a meaningful name.', 'Screen reader name to check')] : []),
    ...(count18 ? [issue('18px', count18 + (count18 === 1 ? ' item uses an 18px icon' : ' items use 18px icons'), '18px falls between the proposed 16px and 20px sizes.',
      'Review the uses and resize to the closest supported size.', 'At 18px')] : []),
  ]
  return <div className="icons-layout">
    <IconPanel title="Filters">
      <TextInput label="Search usage" placeholder="Search icons" hideLabel type="search" error={undefined} value={query}
        onChange={event => { setQuery(event.currentTarget.value); setExpanded(false) }} />
      <h3>Show</h3><div className="icon-filter-list">{Object.entries(filters).map(([label, match]) => <button type="button" key={label}
        aria-pressed={filter === label} onClick={() => { setFilter(label); setExpanded(false) }}><strong>{label}</strong>
        <small>{entries.filter(match).length} icons</small></button>)}</div>
      <SelectInput label="Where" value={where} onChange={event => setWhere(event.currentTarget.value)}>
        <option value="all">Anywhere</option><option value="component">Components</option><option value="pattern">Patterns</option>
        <option value="layout">Layouts</option><option value="unused">Unused</option>
      </SelectInput>
      <SelectInput label="Size" value={size} onChange={event => setSize(event.currentTarget.value)}><option value="">Any size</option>
        {[...new Set(placements.map(use => use.size))].sort((a, b) => a - b).map(value => <option key={value} value={value}>{value}px</option>)}
      </SelectInput>
      <SelectInput label="Sort" value={sort} onChange={event => setSort(event.currentTarget.value)}>
        <option value="uses">Uses, high to low</option><option value="name">Name, A to Z</option>
      </SelectInput>
    </IconPanel>
    <IconPanel title="Where are icons used?" badge={itemCount + (itemCount === 1 ? ' item' : ' items')}>
      <IconIssues issues={issues} />
      <div className="icon-stats">
        <IconUsageStat value={itemCount} label="Items using icons" detail="Components, patterns and layouts" />
        <IconUsageStat value={offScale} label="Off scale" detail="Items with icons outside 16, 20 and 24px" />
        <IconUsageStat value={fixed} label="Fixed colours" detail="Items with direct colour values" />
        <IconUsageStat value={stateOnly.length} label="State only" detail="Icons used outside Default" />
      </div>
      {filtered.length ? <div className="icon-table-scroll"><table className="icon-data-table">
        <thead><tr>{['Icon', 'Uses', 'Where', 'Sizes', 'Status'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{(expanded ? filtered : filtered.slice(0, 10)).map(entry => {
          const needsName = entry.uses.some(use => use.nameStatus === 'missing')
          return <IconDataRow key={entry.name} {...entry}
            cells={[itemCounts.get(entry), [...new Set(entry.uses.map(use => entityAreas[use.kind]))].join(', ') || '—',
              [...new Set(entry.uses.map(use => use.size))].join(' · ') || '—',
              <span className="icon-inline-status" data-warning={needsName} data-unused={entry.uses.length === 0}>
                {needsName ? 'Check' : entry.uses.length ? 'OK' : 'Unused'}</span>]}
            selected={entry === selected} onSelect={() => onSelect(entry.name)} />
        })}</tbody>
      </table></div> : <p className="icon-muted">No icons match these usage filters.</p>}
      {filtered.length > 10 && <button className="doc-add" type="button" onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show fewer icons' : 'Show all ' + filtered.length}</button>}
      <h3>Sizes</h3>
      {itemCount ? barCounts(placements, use => use.size + 'px').map(([label, value]) =>
        <IconUsageBar key={label} label={label} value={value} total={itemCount} />) : <p className="icon-muted">No recorded uses.</p>}
      <h3>Colours</h3>
      {itemCount ? barCounts(placements, use => use.colour).map(([label, value]) =>
        <IconUsageBar key={label} label={label} value={value} total={itemCount} />) : <p className="icon-muted">No recorded colour bindings.</p>}
    </IconPanel>
    <IconPanel title={selected?.name ?? 'Icon usage'} badge={selected && items.size + (items.size === 1 ? ' use' : ' uses')}>
      {blocked && <div className="icon-alert" role="alert"><strong>{blocked} is still in use</strong>
        <p>Replace it in its component versions before retiring it.</p>
        <button className="onboarding-button" type="button" onClick={onCancelRetire}>Cancel retire</button></div>}
      {selected ? <>
        <h3>Where it’s used</h3>
        {items.size ? <ul className="icon-placement-list">{[...items.values()].map(group => {
          const use = group[0]!
          const sizes = [...new Set(group.map(placement => placement.size))].sort((a, b) => a - b)
          return <li key={use.entity}><a href={'#' + entityAreas[use.kind] + '/' + encodeURIComponent(use.entity)}>{use.name}</a>
            <small>{use.kind} · {sizes.map(size => size + 'px').join(', ')}</small></li>
        })}</ul>
          : <p className="icon-muted">This icon is available for future use.</p>}
        <h3>Colour</h3><p className="icon-muted">{[...new Set(uses.map(use => use.colour))].join(', ') || 'No recorded colours.'}</p>
        <h3>Accessibility</h3><p className="icon-muted">{selected.nameStatus === 'decorative' ? 'Decorative icons can have a blank accessible name.'
          : uses.some(use => use.nameStatus === 'missing') ? 'Some placements have no recorded accessible name.'
            : uses.length ? 'Recorded placements have visible text or an accessible name.' : 'No placements to review.'}</p>
        <h3>Actions</h3>
        {uses.some(use => use.size === 18) && <button className="onboarding-button" type="button" onClick={() => onResize(selected.name)}>Move 18px uses to 16px</button>}
        <button className="onboarding-button" type="button" onClick={() => onLibrary(selected.name)}>Edit description</button>
        <button className="onboarding-button" type="button" onClick={() => onRetire(selected.name)}>Retire icon</button>
      </> : <p className="icon-muted">Select an icon to see its usage and available changes.</p>}
      {(queued.length > 0 || blocked) && <><h3>Waiting to be saved</h3>
        {blocked && <UsageActionRow title={'Retire ' + blocked} detail="Still in use" status="Blocked" onRemove={onCancelRetire} />}
        {queued.map(change => <UsageActionRow key={change.name} {...change} status="Draft" />)}</>}
    </IconPanel>
  </div>
}

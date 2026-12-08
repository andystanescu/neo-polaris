import { useId, useMemo, useState } from 'react'
import { assetDependencyGraph, dependencyConnections, draftDependencyId, entityAssetId, entityDependencyHref, foundationEditorHref,
  workspaceDependencyAssets, type Asset, type AssetConnection, type AssetGraph, type WorkingAssetVersion } from '../domain/asset-dependencies.ts'
import type { WorkspaceDraft } from '../domain/first-time-setup.ts'
import type { Entity, Project, Version } from '../domain/project.ts'
import type { FoundationValue } from '../domain/foundations.ts'
import { describeTypography } from '../domain/foundations.ts'
import { entityAreas } from '../domain/catalogue.ts'
import { primitiveShadeParts, type SemanticBindings } from '../domain/colours.ts'
import { buttonBindingEnabled, buttonColourOptions, buttonFields, isButtonContract } from '../domain/button-contract.ts'
import { componentCells, openComponent, selectedComponentVersion } from '../domain/component-editor.ts'
import { resolveDimensions } from '../domain/dimensions.ts'
import { readBrandingDraft, readColourDraft, readComponentDrafts, readDimensionsDraft, readElevationDraft,
  readSimpleFoundationDraft, readTypographyDraft } from './preview-session.ts'
import { TextInput } from './form-fields.tsx'
import { Switch } from './switch.tsx'
import { DependencyItem, DependencyItemBadge, type DependencyItemStatus } from './dependency-item.tsx'
import arrowLeft from './assets/icon-arrow-left.svg'
import checkCircle from './assets/icon-check-circle.svg'
import './asset-dependencies.css'

export function decodeDependencySection(section?: string) {
  try { return section ? decodeURIComponent(section) : undefined } catch { return undefined }
}

function useDependencies(workspace: WorkspaceDraft, persistDraft: boolean, current?: WorkingAssetVersion) {
  return useMemo(() => {
    const options = workspaceDependencyAssets(workspace)
    if (!persistDraft) return assetDependencyGraph(workspace.project, options, current ? [current] : [])
    const colours = readColourDraft(workspace)
    const dimensions = readDimensionsDraft(workspace)?.settings
    const typography = readTypographyDraft(workspace)
    const elevation = readElevationDraft(workspace)
    const icons = readSimpleFoundationDraft(workspace, 'icons')?.values
    const drafts: WorkingAssetVersion[] = Object.entries(readComponentDrafts(workspace) ?? {}).flatMap(([key, draft]) => {
      if (!draft || workspace.project.entities[draft.version.entityId]?.kind !== 'component') return []
      return [{ id: draftDependencyId(key), version: draft.version, name: draft.name }]
    })
    if (current) {
      const index = drafts.findIndex(draft => draft.id === current.id)
      if (index < 0) drafts.push(current)
      else drafts[index] = current
    }
    return assetDependencyGraph(workspace.project, { ...options,
      foundations: {
        ...(colours && { colours: colours.colours }),
        ...(dimensions && resolveDimensions(dimensions)),
        ...(typography && { typography: typography.styles }),
        ...(icons && { icons: Object.fromEntries(Object.entries(icons).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) }),
      },
      colourBindings: colours?.bindings ?? options.colourBindings ?? {},
      dimensions: dimensions ?? options.dimensions, typography: typography ?? options.typography,
      elevation: elevation?.entries ?? options.elevation, branding: readBrandingDraft(workspace) ?? options.branding,
    }, drafts)
  }, [workspace, persistDraft, current])
}

function assetHref(asset: Asset) {
  return asset.type === 'foundation' ? foundationEditorHref(asset.kind, asset.token)
    : entityDependencyHref(asset.kind, asset.entityId, asset.versionId === 'figma' ? undefined : asset.versionId)
}

export function EntityDependencyPanel({ workspace, entity, version, section, draft, persistDraft }: {
  workspace: WorkspaceDraft; entity: Entity; version: Version | undefined; section: string | undefined
  draft?: WorkingAssetVersion | undefined; persistDraft: boolean
}) {
  const graph = useDependencies(workspace, persistDraft, draft)
  const requested = decodeDependencySection(section)
  const candidate = requested && graph.assets.get(entityAssetId(entity.id, requested))
  const id = candidate ? candidate.id : entityAssetId(entity.id, draft?.id ?? version?.id ?? 'figma')
  const selectedVersion = candidate && requested ? workspace.project.versions[requested] ?? (draft?.id === requested ? draft?.version : undefined)
    : draft?.version ?? version
  const release = workspaceDependencyAssets(workspace)
  return <EntityDependencies key={id} {...{ graph, id, entity }} version={selectedVersion}
    project={workspace.project} foundations={release.publishedFoundations ?? workspace.project.foundations}
    bindings={release.publishedColourBindings ?? {}} />
}

type Direction = 'uses' | 'usedBy'
type DependencyRow = {
  id: string; name: string; group: string; type: string; detail: string; href?: string
  value?: string; darkValue?: string; swatch?: string; badge?: string; indirect?: boolean; newerHref?: string
  issue?: { title: string; explanation: string; suggestion: string; broken?: boolean; href?: string }
}

function dependencyStatus(row: DependencyRow): DependencyItemStatus {
  if (row.issue?.broken) return 'broken'
  if (row.issue) return 'problem'
  return row.newerHref ? 'behind' : 'ok'
}

const groupOrder = ['Components and patterns', 'Components', 'Patterns', 'Layouts', 'Icons', 'Colour tokens', 'Size tokens', 'Text styles', 'Effects', 'Other foundations']
const foundationGroups = {
  icons: ['Icons', 'Icon'], colours: ['Colour tokens', 'Colour'], spacing: ['Size tokens', 'Spacing'],
  sizes: ['Size tokens', 'Size'], radii: ['Size tokens', 'Radius'], scale: ['Size tokens', 'Scale'],
  typography: ['Text styles', 'Text'], font: ['Text styles', 'Font'], elevation: ['Effects', 'Effect'],
  breakpoints: ['Other foundations', 'Breakpoint'], branding: ['Other foundations', 'Logo'],
} as const

function foundationValue(value: FoundationValue | undefined) {
  return typeof value === 'number' ? `${value} px` : typeof value === 'object' ? describeTypography(value) : value
}

function dependencyRow({ asset, reasons, indirect }: AssetConnection, project: Project, foundations: Project['foundations'],
  bindings: SemanticBindings, direction: Direction): DependencyRow {
  const detail = reasons.map(reason => reason.replace(/([a-z])([A-Z])/g, '$1 $2')).join(' · ')
  const [group, type] = asset.type === 'foundation' ? foundationGroups[asset.kind]
    : [direction === 'uses' ? 'Components and patterns' : { component: 'Components', pattern: 'Patterns', layout: 'Layouts' }[asset.kind], asset.kind]
  const row: DependencyRow = { id: asset.id, name: asset.name, group, type, detail, ...(indirect && { indirect }) }
  if (asset.exists || asset.type === 'foundation') row.href = assetHref(asset)
  if (!asset.exists) {
    row.badge = 'Missing'
    row.issue = { title: `${asset.name} is missing`, explanation: 'This reference cannot resolve in the current workspace.',
      suggestion: 'Restore the missing asset from History if it is available, or replace the reference in the asset that uses it.', broken: true }
  }
  if (asset.type === 'entity') {
    row.value = asset.detail
    const pinned = project.versions[asset.versionId]
    const newer = direction === 'uses' && pinned ? Object.values(project.versions).filter(version =>
      version?.entityId === asset.entityId && 'publishedAt' in version && version.publishedAt &&
      version.number.localeCompare(pinned.number, 'en', { numeric: true }) > 0)
      .sort((a, b) => b!.number.localeCompare(a!.number, 'en', { numeric: true }))[0] : undefined
    if (newer) {
      row.badge = `v${newer.number} available`
      row.newerHref = entityDependencyHref(asset.kind, asset.entityId, newer.id)
    } else if (asset.exists) {
      if (pinned) row.badge = `v${pinned.number}`
      else if (direction === 'usedBy') row.badge = asset.detail
    }
    return row
  }
  const token = asset.token
  const collection = asset.kind === 'scale' || asset.kind === 'font' || asset.kind === 'branding' ? undefined
    : foundations[asset.kind] as Readonly<Partial<Record<string, FoundationValue>>> | undefined
  const value = collection?.[token]
  const formatted = asset.kind === 'icons' ? undefined : foundationValue(value)
  if (formatted) row.value = formatted
  if (direction === 'uses' && !indirect && asset.exists && collection && value === undefined) {
    row.badge = 'Unpublished'
    row.issue = { title: `${asset.name} has no published value`,
      explanation: 'Assets use published Foundation values. This reference cannot resolve from the published Foundations.',
      suggestion: 'Review the foundation token and publish a value for it, or choose an existing published token.',
      href: assetHref(asset), broken: true }
  }
  if (asset.kind === 'colours') {
    if (formatted && /^#[\da-f]{3,8}$/i.test(formatted)) row.swatch = formatted
    const dark = bindings[token as `colour.${string}`]?.dark
    if (dark && foundations.colours[dark]) row.darkValue = foundations.colours[dark]
    const primitive = token.startsWith('colour.') && primitiveShadeParts(token as `colour.${string}`) && !Object.hasOwn(bindings, token)
    if (direction === 'uses' && !indirect && asset.exists && primitive && !row.issue) {
      const semantic = (Object.entries(bindings) as [`colour.${string}`, SemanticBindings[`colour.${string}`]][])
        .filter(([, binding]) => binding?.light === token || binding?.dark === token)
      const role = /focus/i.test(detail) ? 'focus' : /outline|border/i.test(detail) ? 'outline'
        : /text|label/i.test(detail) ? 'label' : 'background'
      const options = buttonColourOptions(foundations, bindings, role)
      const match = semantic.find(([key]) => options.some(([option]) => option === key))
      row.badge = 'Palette colour'
      row.issue = { title: `${asset.name} uses a palette shade directly`, explanation: 'This shade has one value across light and dark modes.',
        suggestion: match ? `Review ${foundationNameForSuggestion(match[0])} for this binding.` : 'Choose a semantic colour with suitable light and dark mappings.',
        href: match ? foundationEditorHref('colours', match[0]) : '#foundations/colours/semantic' }
    }
  }
  return row
}

function foundationNameForSuggestion(token: string) {
  return token.replace(/^colour\./, '').replaceAll('.', '/')
}

function fixedFocusRows(version: Version | undefined, foundations: Project['foundations']): DependencyRow[] {
  if (version?.kind !== 'component' || !isButtonContract(version)) return []
  const target = Object.entries(foundations.sizes ?? {}).find(([key, value]) => key === 'size.focus-ring' && value !== undefined)
  if (!target) return []
  const [token, size] = target
  const values = new Map<string, Set<string>>()
  for (const cell of componentCells(openComponent(version))) {
    const candidate = selectedComponentVersion(version, cell)
    const field = buttonFields(candidate).focusWidth
    const value = candidate.properties[field]
    if (!buttonBindingEnabled(candidate, field) || value?.kind !== 'text' || !/^-?\d+(?:\.\d+)?(?:px)?$/i.test(value.value.trim())) continue
    const px = Number.parseFloat(value.value)
    if (px <= 0) continue
    const text = `${px} px`
    const affected = values.get(text) ?? new Set<string>()
    affected.add(`${cell.variant} · ${cell.size} · ${cell.state}`)
    values.set(text, affected)
  }
  return [...values].map(([value, cells]) => ({
    id: 'fixed-focus-' + value, name: 'Focus ring width', value, group: 'Size tokens', type: 'Fixed', badge: 'Fixed value',
    detail: `${value} · ${cells.size} ${cells.size === 1 ? 'cell' : 'cells'}`,
    issue: { title: `The focus ring uses a fixed width of ${value}`,
      explanation: 'A typed-in width stays the same when the foundation token changes.',
      suggestion: `Review size/focus-ring (${size} px) before changing the binding in the Editor.`,
      href: foundationEditorHref('sizes', token) },
  }))
}

function DependencyGroup({ group, rows, direction, selected, onSelect }: {
  group: string; rows: DependencyRow[]; direction: Direction; selected?: string | undefined; onSelect: (row: DependencyRow) => void
}) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  return <section className="dependency-group" aria-labelledby={id + '-heading'}>
    <h3 id={id + '-heading'}>{group} · {rows.length}</h3>
    <ul id={id}>{(expanded ? rows : rows.slice(0, 4)).map(row => <li key={row.id}>
      <DependencyItem name={row.name} type={row.type} detail={row.indirect ? row.detail + ' · Indirect' : row.detail}
        swatch={row.swatch} badge={row.badge} status={dependencyStatus(row)} selected={selected === row.id}
        icon={direction === 'usedBy' ? <img src={arrowLeft} alt="" width={16} height={16} /> : undefined}
        onSelect={() => onSelect(row)} />
    </li>)}</ul>
    {rows.length > 4 && <button type="button" className="dependency-text-action" aria-controls={id}
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show fewer' : `Show ${rows.length - 4} more`}</button>}
  </section>
}

function EntityDependencies({ graph, id, entity, project, version, foundations, bindings }: {
  graph: AssetGraph; id: string; entity: Entity; project: Project; version: Version | undefined
  foundations: Project['foundations']; bindings: SemanticBindings
}) {
  const [problems, setProblems] = useState(false)
  const [includeIndirect, setIncludeIndirect] = useState(false)
  const [search, setSearch] = useState('')
  const [selection, select] = useState<{ direction: Direction; id: string }>()
  const [dismissed, setDismissed] = useState<string[]>([])
  const searchId = useId()
  const root = `#${entityAreas[entity.kind]}/${encodeURIComponent(entity.id)}`
  const editor = root + (entity.kind === 'component' ? '/editor' : version?.kind === 'pattern' && version.presentation === 'filter-tag-group' ? '/configure' : '/overview')
  const directUses = graph.uses(id)
  const directUsedBy = entity.kind === 'layout' ? [] : graph.usedBy(id)
  const fixed = fixedFocusRows(version, foundations)
  const uses = [...fixed, ...dependencyConnections(graph, id, 'uses', includeIndirect).map(connection =>
    dependencyRow(connection, project, foundations, bindings, 'uses'))]
  const usedBy = entity.kind === 'layout' ? [] : dependencyConnections(graph, id, 'usedBy', includeIndirect).map(connection =>
    dependencyRow(connection, project, foundations, bindings, 'usedBy'))
  const issues = uses.filter(row => row.issue && !row.indirect).sort((a, b) => Number(Boolean(b.issue?.broken)) - Number(Boolean(a.issue?.broken)))
  const notices = issues.filter(row => !dismissed.includes(row.id))
  const query = search.trim().toLowerCase()
  const filter = (row: DependencyRow) => (!problems || row.issue) &&
    (!query || [row.name, row.type, row.detail, row.value, row.darkValue, row.badge, row.group].some(value => value?.toLowerCase().includes(query)))
  const columns = [
    { direction: 'uses', title: `What ${entity.name} uses`, detail: `Things inside ${entity.name}. When one of them changes, ${entity.name} can pick up the change.`,
      rows: uses, count: directUses.length + fixed.length },
    { direction: 'usedBy', title: `What uses ${entity.name}`, detail: `Things built with ${entity.name}. They get your changes when they move to the new version.`,
      rows: usedBy, count: directUsedBy.length },
  ] as const
  const selected = selection ?? (issues[0] ? { direction: 'uses', id: issues[0].id } : undefined)
  const chosen = columns.find(column => column.direction === selected?.direction)?.rows.find(row => row.id === selected?.id && filter(row))
  const focusIssue = (row: DependencyRow) => {
    setSearch('')
    select({ direction: 'uses', id: row.id })
    requestAnimationFrame(() => document.getElementById(searchId + '-inspector')?.focus())
  }
  return <div className="entity-dependencies">
    {notices.length > 0 && <section className="dependency-attention" aria-label="Things to look at">
      <h2>{notices.length} {notices.length === 1 ? 'thing' : 'things'} to look at</h2>
      <p>Review these references before changing this asset.</p>
      <div>{notices.slice(0, 2).map(row => <article key={row.id}>
        <h3>{row.issue?.title}</h3><p>{row.issue?.explanation}</p><p><strong>Suggested fix</strong> {row.issue?.suggestion}</p>
        <div className="dependency-inspector-actions">
          <button type="button" className="onboarding-button" onClick={() => focusIssue(row)}>Review dependency</button>
          <button type="button" className="dependency-text-action" onClick={() => {
            setDismissed([...dismissed, row.id])
            document.getElementById(searchId)?.focus()
          }}>Dismiss reminder</button>
        </div>
      </article>)}</div>
      {notices.length > 2 && <button type="button" className="dependency-text-action" onClick={() => {
        setProblems(true)
        setSearch('')
        document.getElementById(searchId)?.focus()
      }}>Show all {issues.length} problems</button>}
    </section>}
    {(uses.length > 0 || usedBy.length > 0) && <div className="dependency-filters">
      {problems && <button type="button" className="dependency-text-action" onClick={() => setProblems(false)}>Show all dependencies</button>}
      <div className="dependency-filter-inputs">
        <Switch label="Include indirect uses" checked={includeIndirect} onChange={setIncludeIndirect} />
        <TextInput id={searchId} label="Find a dependency" hideLabel error={undefined} type="search" placeholder="Find a dependency"
          value={search} onChange={event => setSearch(event.currentTarget.value)} fieldRole="search"
          leadingAccessory={<span className="form-icon form-icon-search" aria-hidden="true" />} />
      </div>
    </div>}
    <div className="dependency-grid">
      {columns.map(column => {
        const rows = column.rows.filter(filter)
        return <section key={column.direction} className="onboarding-panel dependency-column">
          <h2>{column.title}<span className="asset-dependency-count">{column.count}</span></h2>
          <p>{column.detail}</p>
          {groupOrder.map(group => {
            const grouped = rows.filter(row => row.group === group)
              .sort((a, b) => Number(Boolean(b.issue)) - Number(Boolean(a.issue)))
            return grouped.length > 0 && <DependencyGroup key={group} group={group} rows={grouped} direction={column.direction}
              selected={selected?.direction === column.direction ? selected.id : undefined}
              onSelect={row => select({ direction: column.direction, id: row.id })} />
          })}
          {!rows.length && <div className="dependency-empty">
            <img src={checkCircle} alt="" />
            <h3>{query || problems ? 'No matching dependencies' : column.direction === 'uses' ? 'Nothing inside yet'
              : `Nothing uses ${entity.name} yet`}</h3>
            <p>{query || problems ? 'Try a different search or filter.' : column.direction === 'uses'
              ? 'Tokens, icons, text styles and assets show up here when they are used.'
              : entity.kind === 'layout' ? 'Layouts are whole screens.' : 'This updates when another asset uses this one.'}</p>
            {!query && !problems && column.direction === 'uses' && <a className="onboarding-button onboarding-button-outline"
              href={editor}>Open {entity.kind === 'component' ? 'Editor' : 'asset'}</a>}
          </div>}
        </section>
      })}
      <aside className="onboarding-panel dependency-inspector" id={searchId + '-inspector'} tabIndex={-1}
        aria-label="Dependency inspector" aria-live="polite">
        <span className="dependency-overline">{chosen ? 'Selected' : 'About this tab'}</span>
        <h2>{chosen?.name ?? 'Dependencies'}{chosen?.badge && <DependencyItemBadge label={chosen.badge} status={dependencyStatus(chosen)} />}</h2>
        {chosen ? <>
          <dl><dt>{selected?.direction === 'uses' ? 'Used for' : 'Reference'}</dt><dd>{chosen.detail}</dd>
            {chosen.value && <><dt>{chosen.newerHref ? 'Pinned version' : chosen.darkValue ? 'Light value' : 'Current value'}</dt><dd>{chosen.value}</dd></>}
            {chosen.darkValue && <><dt>Dark value</dt><dd>{chosen.darkValue}</dd></>}
            <dt>Relationship</dt><dd>{chosen.indirect ? 'Indirect' : 'Direct'}</dd></dl>
          {chosen.issue && <><h3>What we found</h3><p>{chosen.issue.title}</p>
            <h3>Why it matters</h3><p>{chosen.issue.explanation}</p><h3>Suggested fix</h3><p>{chosen.issue.suggestion}</p></>}
          <div className="dependency-inspector-actions">
            {chosen.issue?.href && <a className="onboarding-button" data-primary="true" href={chosen.issue.href}>Review token</a>}
            {chosen.href && <a className="onboarding-button onboarding-button-outline" href={chosen.href}>View dependency</a>}
            {chosen.newerHref && <a className="onboarding-button" href={chosen.newerHref}>View newer version</a>}
            {chosen.issue && <a className="onboarding-button onboarding-button-outline" href={editor}>Open {entity.kind === 'component' ? 'Editor' : 'asset'}</a>}
          </div>
        </> : <>
          <h3>What you’ll see here</h3><p>See what this asset is built from and what is built with it. Select a row to inspect it.</p>
          <h3>Problems</h3><p>Broken references, fixed values and direct palette colours appear with suggested fixes.</p>
        </>}
        <div className="dependency-inspector-impact">
          <h3>If you change {entity.name}</h3>
          <p>{directUsedBy.length ? `${directUsedBy.length} direct ${directUsedBy.length === 1 ? 'reference uses' : 'references use'} this version. Saved references keep their pinned versions.`
            : 'Nothing directly references this version.'}</p>
          <h3>Where this comes from</h3>
          <p>{graph.assets.get(id)?.detail ?? 'Working draft'} · Workspace dependency data</p>
          {version && entity.kind === 'component' && <a href={root + '/history'}>See changes in History</a>}
        </div>
      </aside>
    </div>
    <p className="dependency-footnote">Counts show direct uses. Turn on Include indirect uses to follow dependencies through other assets.</p>
  </div>
}

import { resolveComposition, type ResolvedComposition } from '../domain/composition.ts'
import type { Entity, Project } from '../domain/project.ts'
import { describeTypography, type Foundations, type FoundationValue } from '../domain/foundations.ts'
import { ComponentCard } from './component-card.tsx'

import { categories, categoryNames, entityAreas, type Category } from '../domain/catalogue.ts'

export function currentVersion(project: Project, entity: Entity) {
  return Object.values(project.versions).filter(v => v?.entityId === entity.id && v.kind === entity.kind)
    .sort((a,b) => b!.number.localeCompare(a!.number, 'en', { numeric: true }))[0]
}

export function CompositionPreview({ node, width }: { node: ResolvedComposition; width?: number }) {
  if (node.kind === 'component') {
    return <span data-element={node.element.element} style={node.element.styles}>{node.element.content}</span>
  }
  return <div className="catalogue-composition">{node.regions.map(region => {
    const arrangement = width === undefined ? region.base
      : [...region.responsive].reverse().find(rule => rule.minWidthPx <= width) ?? region.base
    return <div key={region.id} style={{ display: 'flex', flexDirection: arrangement.flow,
      alignItems: arrangement.alignment, gap: arrangement.gapPx }}>
      {region.items.map((child, index) => <CompositionPreview key={index} node={child} {...(width === undefined ? {} : { width })} />)}
    </div>
  })}</div>
}

export function EntityCard({ project, entity }: { project: Project; entity: Entity }) {
  const version = currentVersion(project, entity)
  let preview
  let invalid = false
  if (version) {
    try {
      preview = <CompositionPreview node={resolveComposition(project, { kind: entity.kind, entityId: entity.id, versionId: version.id })} />
    } catch { invalid = true }
  }
  return <ComponentCard title={entity.name} version={version?.number} status={invalid ? 'Issues' : 'Draft'}
    meta={[entity.kind, version?.contract.purpose].filter(Boolean).join(' · ')}
    href={`#${entityAreas[entity.kind]}/${encodeURIComponent(entity.id)}`} preview={preview ?? (entity.figmaDraft ? 'Figma draft' : 'Preview unavailable')} />
}

function FoundationSample({ category, value }: { category: Category; value: FoundationValue }) {
  if (typeof value === 'object') return <span className="catalogue-type" style={{ fontFamily: value.fontFamily,
    fontWeight: value.fontWeight, fontStyle: value.fontStyle, letterSpacing: value.letterSpacing }}>Aa</span>
  if (typeof value === 'number') return <span className="catalogue-measure"><i style={category === 'radii'
    ? { width: 36, height: 36, borderRadius: value } : { width: Math.max(1, value) }} />{value}px</span>
  if (category === 'colours') return <span className="catalogue-swatch" style={{ backgroundColor: value }} />
  if (category === 'elevation') return <span className="catalogue-elevation" style={{ boxShadow: value }} />
  if (category === 'icons') return <img width="32" height="32" alt="" src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(value)} />
  return null
}

export function FoundationCards({ foundations }: { foundations: Foundations }) {
  return <ul className="catalogue-grid" aria-label="Foundation categories">{categories.map(category => {
    const entries = Object.entries(foundations[category] ?? {})
    const unit = category === 'icons' ? 'icon' : category === 'typography' ? 'type style' : 'token'
    return <ComponentCard key={category} title={categoryNames[category]} href={'#foundations/' + category}
      status={entries.length ? 'Draft' : 'Empty'} meta={entries.length + ' ' + unit + (entries.length === 1 ? '' : 's')}
      preview={entries.length ? entries.slice(0,4).map(([key,value]) => <FoundationSample key={key} category={category} value={value} />)
        : 'No preview yet'} />
  })}</ul>
}

export function FoundationDetails({ foundations, category }: { foundations: Foundations; category: Category }) {
  const entries = Object.entries(foundations[category] ?? {})
  return <section className="onboarding-panel">{entries.length ? <dl className="workspace-tokens">
    {entries.map(([key,value]) => <div key={key} data-search-target={encodeURIComponent(key)} tabIndex={-1}>
      <dt>{key}</dt><dd>{category === 'icons' ? <FoundationSample category={category} value={value} /> :
        typeof value === 'object' ? describeTypography(value) : typeof value === 'number' ? value + 'px' : value}</dd>
    </div>)}</dl> : <p>No entries yet.</p>}</section>
}

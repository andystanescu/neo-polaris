import type { CSSProperties } from 'react'
import { resolveComposition, type ResolvedComposition } from '../domain/composition.ts'
import type { Entity, Project } from '../domain/project.ts'
import { describeTypography, type Foundations, type FoundationValue } from '../domain/foundations.ts'
import { paletteShadeSteps, splitColours, type Colours, type ColourWorkingDraft, type SemanticBindings } from '../domain/colours.ts'
import { ComponentCard } from './component-card.tsx'
import { FoundationTokenGroups } from './foundation-token-groups.tsx'
import { dimensionKinds, dimensionValue, openDimensions, type DimensionSettings } from '../domain/dimensions.ts'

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

function PaletteComposition({ colours, bindings }: { colours: Colours; bindings: SemanticBindings }) {
  const samples = splitColours(colours).palettes.flatMap(palette => {
    const step = [...paletteShadeSteps(palette)].sort((a, b) => Math.abs(a - 500) - Math.abs(b - 500))
      .find(step => palette.shades[step] && !bindings[`colour.${palette.id}.${step}`])
    return step === undefined ? [] : [{ palette: palette.id, shade: palette.shades[step] }]
  })
  if (!samples.length) return 'No preview yet'
  const rows = Math.ceil(Math.sqrt(samples.length / 2))
  const columns = Math.ceil(samples.length / rows)
  return <div className="catalogue-palette-composition" style={{ '--palette-rows': rows, '--palette-columns': columns } as CSSProperties}>
    {samples.map(({ palette, shade }) => <span key={palette} style={{ backgroundColor: shade }} />)}
  </div>
}

export function FoundationCards({ foundations, bindings = {}, colourDraft, dimensions }: {
  foundations: Foundations; bindings?: SemanticBindings | undefined
  colourDraft?: Pick<ColourWorkingDraft, 'colours' | 'bindings'> | undefined
  dimensions?: DimensionSettings | undefined
}) {
  return <ul className="catalogue-grid" aria-label="Foundation categories">{categories.flatMap(category => {
    if (category === 'sizes' || category === 'radii') return []
    if (category === 'spacing') {
      const count = dimensionKinds.reduce((total, kind) => total + Object.keys(foundations[kind] ?? {}).length, 0)
      const settings = openDimensions(foundations, dimensions)
      const populated = count > 0 || !!dimensions
      return [<ComponentCard key="dimensions" title="Dimensions" href="#foundations/dimensions" status={populated ? 'Draft' : 'Empty'}
        meta={populated ? `${settings.steps.length} scale steps · ${count} tokens` : 'Shared spacing, size and radius scale'}
        preview={populated ? settings.steps.filter(step => dimensionValue(step, settings.base) > 0).slice(0, 4)
          .map(step => <FoundationSample key={step.id} category="spacing" value={dimensionValue(step, settings.base)} />) : 'No preview yet'} />]
    }
    const entries = Object.entries(foundations[category] ?? {})
    const unit = category === 'icons' ? 'icon' : category === 'typography' ? 'type style' : 'token'
    return [<ComponentCard key={category} title={categoryNames[category]} href={'#foundations/' + category}
      status={entries.length ? 'Draft' : 'Empty'} meta={entries.length + ' ' + unit + (entries.length === 1 ? '' : 's')}
      preview={category === 'colours' ? <PaletteComposition colours={colourDraft?.colours ?? foundations.colours} bindings={colourDraft?.bindings ?? bindings} />
        : entries.length ? entries.slice(0,4).map(([key,value]) => <FoundationSample key={key} category={category} value={value} />)
        : 'No preview yet'} />]
  })}</ul>
}

export function FoundationDetails({ foundations, category }: { foundations: Foundations; category: Category }) {
  const values: Readonly<Partial<Record<string, FoundationValue>>> = foundations[category] ?? {}
  const tokens = Object.keys(values)
  return <section className="onboarding-panel">{tokens.length ? <FoundationTokenGroups category={category} tokens={tokens} renderValue={token => {
    const value = values[token]
    if (value === undefined) return null
    return category === 'icons' ? <FoundationSample category={category} value={value} />
      : typeof value === 'object' ? describeTypography(value) : typeof value === 'number' ? value + 'px' : value
  }} /> : <p>No entries yet.</p>}</section>
}

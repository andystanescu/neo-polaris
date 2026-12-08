import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { resolveComposition, type ResolvedComposition } from '../domain/composition.ts'
import type { ComponentVersion, Entity, Project } from '../domain/project.ts'
import { firstComponentCell, openComponent, type ComponentType } from '../domain/component-editor.ts'
import { catalogueStateCategories, componentStateCategories, type ComponentStateCategory } from '../domain/component-state-categories.ts'
import { describeTypography, type Foundations, type FoundationValue } from '../domain/foundations.ts'
import { paletteShadeSteps, splitColours, type Colours, type ColourWorkingDraft, type SemanticBindings } from '../domain/colours.ts'
import { ComponentCard } from './component-card.tsx'
import { SegmentedPatternPreview } from './segmented-control.tsx'
import { FilterTagPreview } from './filter-tag-preview.tsx'
import { TextInputPreview } from './text-input-preview.tsx'
import { figmaComponentType, mappedFigmaComponentDraft } from '../domain/figma-component-types.ts'
import { FilterTag } from './filter-tag.tsx'
import { ComponentSpecimen, InteractiveCompositionSpecimen, type FoundationRelease, type PreviewMode } from './component-editor-controls.tsx'
import { additionalComponentTypes } from './component-family-preview.tsx'
import { FoundationTokenGroups } from './foundation-token-groups.tsx'
import { dimensionKinds, dimensionValue, openDimensions, type DimensionSettings } from '../domain/dimensions.ts'
import { brandingRoute, brandingTokens, resolvedLogoPaints } from '../domain/branding.ts'
import { LogoArtwork } from './logo-artwork.tsx'

import { categories, categoryNames, entityAreas, type Category } from '../domain/catalogue.ts'

export function currentVersion(project: Project, entity: Entity) {
  return Object.values(project.versions).filter(v => v?.entityId === entity.id && v.kind === entity.kind)
    .sort((a,b) => b!.number.localeCompare(a!.number, 'en', { numeric: true }))[0]
}

export function libraryVersion(project: Project, entity: Entity) {
  const published = Object.values(project.versions).filter(version => version?.entityId === entity.id &&
    version.kind === 'component' && version.publishedAt)
    .sort((a, b) => (b?.kind === 'component' ? b.publishedAt ?? '' : '').localeCompare(a?.kind === 'component' ? a.publishedAt ?? '' : ''))[0]
  return published ?? currentVersion(project, entity)
}

type ComponentCategory = ComponentType | 'Unassigned'

function componentCategory(entity: Entity, version: ReturnType<typeof currentVersion>): ComponentCategory {
  if (version?.kind === 'component' && version.editor) return openComponent(version).type
  return figmaComponentType(entity) ?? (version?.kind === 'component' ? openComponent(version).type : 'Unassigned')
}

export function ComponentsCatalogue({ release, entities, mode }: {
  release: FoundationRelease; entities: readonly Entity[]; mode: PreviewMode
}) {
  const [selected, setSelected] = useState<ComponentStateCategory | 'All'>('All')
  const filters = ['All', ...componentStateCategories] as const
  const results = selected === 'All' ? entities : entities.filter(entity => {
    const saved = currentVersion(release.project, entity)
    const version = saved?.kind === 'component' ? saved : undefined
    const draft = version?.editor ? undefined : mappedFigmaComponentDraft(entity, release.project.foundations)
    return catalogueStateCategories(entity, version, draft).includes(selected)
  })
  return <>
    <div className="catalogue-state-filters" role="group" aria-label="Filter components by state category">
      {filters.map(category => <FilterTag key={category} label={category} selected={selected === category} onClick={() => setSelected(category)} />)}
    </div>
    {results.length ? <ul className="catalogue-grid" aria-label="Components">
      {results.map(entity => <EntityCard key={entity.id} release={release} entity={entity} mode={mode} />)}
    </ul> : <p>{selected === 'All' ? 'This workspace has no components yet.' : 'No components in this category.'}</p>}
  </>
}

export function CompositionPreview({ node, width, interactive }: {
  node: ResolvedComposition; width?: number; interactive?: { release: FoundationRelease; mode: PreviewMode }
}) {
  if (node.kind === 'pattern' && node.segmented) return <SegmentedPatternPreview presentation={node.segmented} interactive={Boolean(interactive)} />
  if (node.kind === 'pattern' && node.filter) return <FilterTagPreview design={node.filter} interactive={Boolean(interactive)} />
  if (node.kind === 'component') {
    if (node.element.textInput) return <TextInputPreview design={node.element.textInput} interactive={Boolean(interactive)} />
    if (node.element.filter) return <FilterTagPreview design={node.element.filter} interactive={Boolean(interactive)} />
    const type = node.version.editor?.type
    if (interactive && (type ? ['Button', 'Switch', 'Text Input', 'List Item', 'Segment', 'Tag'].includes(type)
      || additionalComponentTypes.has(type) : node.element.element === 'button')) {
      return <InteractiveCompositionSpecimen key={node.version.id} version={node.version} {...interactive} />
    }
    const { icon, accessibleName } = node.element
    const graphic = icon && <span aria-hidden="true" className="component-specimen-icon" style={{
      '--part-icon': `url("${icon.src}")`, color: icon.colour, width: icon.size, height: icon.size,
    } as CSSProperties} />
    return <span data-element={node.element.element} {...(accessibleName ? { role: 'img', 'aria-label': accessibleName } : {})}
      style={{ ...(icon ? { display: 'inline-flex', gap: 8, alignItems: 'center' } : {}), ...node.element.styles }}>
      {icon?.position !== 'Trailing' && graphic}{node.element.content}{icon?.position !== 'Leading' && graphic}
    </span>
  }
  return <div className="catalogue-composition">{node.regions.map(region => {
    const arrangement = width === undefined ? region.base
      : [...region.responsive].reverse().find(rule => rule.minWidthPx <= width) ?? region.base
    return <div key={region.id} style={{ display: 'flex', flexDirection: arrangement.flow,
      alignItems: arrangement.alignment, gap: arrangement.gapPx }}>
      {region.items.map((child, index) => <CompositionPreview key={index} node={child}
        {...(width === undefined ? {} : { width })} {...(interactive ? { interactive } : {})} />)}
    </div>
  })}</div>
}

function ComponentCardSpecimen({ version, release, mode }: { version: ComponentVersion; release: FoundationRelease; mode: PreviewMode }) {
  const frame = useRef<HTMLDivElement>(null)
  const specimen = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const available = frame.current
    const sample = specimen.current
    if (!available || !sample) return
    const fit = () => {
      if (!sample.offsetWidth || !sample.offsetHeight) return
      setScale(Math.min(1, available.clientWidth / sample.offsetWidth, available.clientHeight / sample.offsetHeight))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(available)
    observer.observe(sample)
    return () => observer.disconnect()
  }, [])
  return <div className="catalogue-specimen-frame" ref={frame} data-mode={mode}>
    <div className="catalogue-specimen-sample" ref={specimen} style={{ scale }}>
      <ComponentSpecimen version={version} cell={firstComponentCell(openComponent(version))} release={release} mode={mode} />
    </div>
  </div>
}

export function EntityCard({ release, entity, mode, library = false }: {
  release: FoundationRelease; entity: Entity; mode: PreviewMode; library?: boolean
}) {
  const project = release.project
  const version = library ? libraryVersion(project, entity) : currentVersion(project, entity)
  const mappedDraft = !version && mappedFigmaComponentDraft(entity, project.foundations)
  const category = entity.kind === 'component' ? componentCategory(entity, version) : undefined
  let preview = mappedDraft ? <ComponentCardSpecimen version={mappedDraft} release={release} mode={mode} /> : undefined
  let invalid = false
  if (version) {
    if (version.kind === 'component') preview = <ComponentCardSpecimen version={version} release={release} mode={mode} />
    try {
      const composition = resolveComposition(project, { kind: entity.kind, entityId: entity.id, versionId: version.id })
      if (version.kind !== 'component') preview = <CompositionPreview node={composition} />
    } catch { invalid = true }
  }
  return <ComponentCard title={entity.name} version={version?.number}
    status={invalid ? 'Issues' : version?.kind === 'component' && version.publishedAt ? 'Published' : 'Draft'}
    meta={[category === 'Unassigned' ? 'Type unassigned' : category ?? entity.kind,
      (version || mappedDraft || undefined)?.contract.purpose].filter(Boolean).join(' · ')}
    href={`#${library ? 'library' : entityAreas[entity.kind]}/${encodeURIComponent(entity.id)}`} preview={preview ?? (entity.figmaDraft ? 'Figma draft' : 'Preview unavailable')} />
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

export function FoundationCards({ foundations, bindings = {}, colourDraft, dimensions, release, brandingSaved }: {
  foundations: Foundations; bindings?: SemanticBindings | undefined
  colourDraft?: Pick<ColourWorkingDraft, 'colours' | 'bindings'> | undefined
  dimensions?: DimensionSettings | undefined
  release?: FoundationRelease | undefined
  brandingSaved: boolean
}) {
  const published = { colours: release?.colour, typography: release?.typography, elevation: release?.elevation, icons: release?.icons }
  const branding = release?.branding?.branding
  const logo = branding?.artwork.light ?? branding?.artwork.dark
  return <ul className="catalogue-grid" aria-label="Foundation categories">{categories.flatMap(category => {
    if (category === 'sizes' || category === 'radii' || category === 'breakpoints') return []
    if (category === 'spacing') {
      const count = dimensionKinds.reduce((total, kind) => total + Object.keys(foundations[kind] ?? {}).length, 0)
      const settings = openDimensions(foundations, dimensions)
      const populated = count > 0 || !!dimensions
      return [<ComponentCard key="dimensions" title="Dimensions" href="#foundations/dimensions"
        status={release?.dimensions ? 'Published' : populated ? 'Draft' : 'Empty'}
        meta={populated ? `${settings.steps.length} scale steps · ${count} tokens` : 'Shared spacing, size and radius scale'}
        preview={populated ? settings.steps.filter(step => dimensionValue(step, settings.base) > 0).slice(0, 4)
          .map(step => <FoundationSample key={step.id} category="spacing" value={dimensionValue(step, settings.base)} />) : 'No preview yet'} />]
    }
    const entries = Object.entries(foundations[category] ?? {})
    const populated = entries.length > 0 || (category === 'colours' && Object.keys(colourDraft?.colours ?? {}).length > 0)
    const unit = category === 'icons' ? 'icon' : category === 'typography' ? 'type style' : 'token'
    return [<ComponentCard key={category} title={categoryNames[category]} href={'#foundations/' + category}
      status={published[category] ? 'Published' : populated ? 'Draft' : 'Empty'} meta={entries.length + ' ' + unit + (entries.length === 1 ? '' : 's')}
      preview={category === 'colours' ? <PaletteComposition colours={colourDraft?.colours ?? foundations.colours} bindings={colourDraft?.bindings ?? bindings} />
        : entries.length ? entries.slice(0,4).map(([key,value]) => <FoundationSample key={key} category={category} value={value} />)
        : 'No preview yet'} />]
  })}
    <ComponentCard title="Branding" href={brandingRoute} meta={branding?.name || 'Logo artwork and attributes'}
      status={branding ? 'Published' : brandingSaved ? 'Draft' : 'Empty'}
      preview={logo && branding && release ? <LogoArtwork asset={logo} alt="" width={branding.width}
        colours={resolvedLogoPaints(branding, brandingTokens(release.project.foundations.colours, release.bindings), branding.artwork.light ? 'light' : 'dark')} />
        : 'No preview yet'} />
  </ul>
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

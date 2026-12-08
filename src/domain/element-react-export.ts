import { resolveSemanticColours, type SemanticBindings } from './colours.ts'
import { designStyleValue, resolveProperty, resolveToken } from './foundations.ts'
import type { Entity, PatternVersion, LayoutVersion, Project } from './project.ts'
import type { ReactDownload } from './react-export.ts'

export function elementReactDownload(project: Project, version: PatternVersion | LayoutVersion, entity: Entity,
  bindings: SemanticBindings): ReactDownload {
  const foundations = project.foundations
  const slug = entity.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || entity.kind
  const name = 'Polaris' + slug.split('-').map(part => part[0]?.toUpperCase() + part.slice(1)).join('')
  const versionSlug = version.number.replace(/[^a-z0-9.-]/gi, '-') || '1'
  const special = version.kind === 'pattern' ? version.presentation : undefined
  const tagGap = version.properties.tagGap
  const regions = version.regions.map(({ id, base, responsive }) => ({
    id,
    base: special === 'segmented-control' ? { flow: 'row', alignment: 'center', gap: 2 }
      : special === 'filter-tag-group' ? { flow: 'row', alignment: 'start',
        gap: Number.parseFloat(String(tagGap ? resolveProperty(foundations, tagGap) : 8)) }
      : { flow: base.flow, alignment: base.alignment, gap: resolveToken(foundations.spacing, base.gap) },
    responsive: responsive.map(({ from, flow, alignment, gap }) => ({
      from: resolveToken(foundations.breakpoints, from), flow, alignment, gap: resolveToken(foundations.spacing, gap),
    })).sort((a, b) => b.from - a.from),
  }))
  const styles = (mode: 'light' | 'dark') => {
    const resolved = { ...foundations, colours: resolveSemanticColours(foundations.colours, bindings, mode) }
    return Object.fromEntries([['backgroundColor', version.properties.surface ?? version.properties.fill],
      ['padding', version.properties.padding], ['borderRadius', version.properties.radius]].flatMap(([key, value]) =>
      typeof key === 'string' && value && typeof value !== 'string' ? [[key, designStyleValue(resolveProperty(resolved, value))]] : []))
  }
  return { name: `${slug}-v${versionSlug}.tsx`, source: [
    "import { createElement, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'",
    '',
    'type RegionId = ' + (regions.map(region => JSON.stringify(region.id)).join(' | ') || 'never'),
    "type Arrangement = { flow: CSSProperties['flexDirection']; alignment: CSSProperties['alignItems']; gap: number }",
    'type Region = { id: RegionId; base: Arrangement; responsive: readonly (Arrangement & { from: number })[] }',
    'const regions: readonly Region[] = ' + JSON.stringify(regions, null, 2),
    'const styles = ' + JSON.stringify({ light: styles('light'), dark: styles('dark') }, null, 2) + ' as const',
    "export type Props = { mode?: 'light' | 'dark'; width?: number; slots?: Partial<Record<RegionId, ReactNode>> }",
    '',
    'function subscribe(callback: () => void) {',
    "  window.addEventListener('resize', callback)",
    "  return () => window.removeEventListener('resize', callback)",
    '}',
    '',
    `export default function ${name}({ mode = 'light', width, slots = {} }: Props) {`,
    '  const viewport = useSyncExternalStore(subscribe, () => window.innerWidth, () => 0)',
    "  return createElement('div', { style: styles[mode] }, regions.map(region => {",
    '    const arrangement = region.responsive.find(rule => (width ?? viewport) >= rule.from) ?? region.base',
    "    return slots[region.id] == null ? null : createElement('div', { key: region.id, style: {",
    "      display: 'flex', flexDirection: arrangement.flow, alignItems: arrangement.alignment, gap: arrangement.gap,",
    '    } }, slots[region.id])',
    '  }))',
    '}',
    '',
  ].join('\n') }
}

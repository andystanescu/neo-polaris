import { foundationTokenLabel, foundationTokenPrefixes, type Category } from './catalogue.ts'
import { colourReactSource, resolveSemanticColours, type SemanticBindings } from './colours.ts'
import { resolveComposition, type ResolvedComposition } from './composition.ts'
import type { Foundations, FoundationValue } from './foundations.ts'
import type { Entity, Project, Version } from './project.ts'
import { openTypography, typographyReactSource, type TypographySettings } from './typography.ts'
import type { DarkElevationStyles } from './elevation.ts'

export type ReactDownload = { name: string; source: string }
type TokenCategory = Exclude<Category, 'colours' | 'typography'>
const tokenCategories = ['spacing', 'sizes', 'radii', 'breakpoints', 'elevation', 'icons'] as const

export function foundationReactDownload(category: TokenCategory, values: Readonly<Partial<Record<string, FoundationValue>>>): ReactDownload {
  const namespace = foundationTokenPrefixes[category]
  const tokens = Object.fromEntries(Object.entries(values).flatMap(([id, value]) => {
    if (value === undefined) return []
    const token = namespace + '/' + foundationTokenLabel(category, id)
    return [[token, category === 'icons' && typeof value === 'string'
      ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(value) : value]]
  }))
  if (category === 'icons') return {
    name: 'polaris-icons.tsx',
    source: [
      "import { createElement, type ImgHTMLAttributes } from 'react'",
      '',
      'export const iconSources = ' + JSON.stringify(tokens, null, 2) + ' as const',
      '',
      "type IconProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { name: keyof typeof iconSources }",
      "export function Icon({ name, alt = '', ...props }: IconProps) {",
      "  return createElement('img', { ...props, src: iconSources[name], alt })",
      '}',
      '',
    ].join('\n'),
  }
  return {
    name: `polaris-${category}.ts`,
    source: [
      category === 'elevation' ? '// Use these values with the React boxShadow style property.'
        : '// Measurements are in pixels.',
      `export const ${category} = ` + JSON.stringify(tokens, null, 2) + ' as const',
      '',
    ].join('\n'),
  }
}

export function workspaceReactDownload(scope: string, foundations: Foundations, bindings: SemanticBindings = {},
  typography?: TypographySettings): ReactDownload {
  const tokenSource = (category: TokenCategory) => foundationReactDownload(category, foundations[category] ?? {}).source
  if (scope === 'colours') return { name: 'polaris-colours.ts', source: colourReactSource(foundations.colours, bindings) }
  const types = () => typographyReactSource(openTypography(foundations.typography, typography))
  if (scope === 'typography') return { name: 'polaris-typography.ts', source: types() }
  if (scope === 'icons') return foundationReactDownload('icons', foundations.icons ?? {})
  if (scope === 'dimensions') return { name: 'polaris-dimensions.ts', source: (['spacing', 'sizes', 'radii', 'breakpoints'] as const)
    .map(tokenSource).join('\n') }
  return { name: 'polaris-foundations.ts', source: [types(), colourReactSource(foundations.colours, bindings),
    ...tokenCategories.map(tokenSource)].join('\n') }
}

function exportNode(node: ResolvedComposition): object {
  if (node.kind === 'component') return { ...node.element, entityId: node.version.entityId }
  return { regions: node.regions.map(region => ({ ...region, items: region.items.map(exportNode) })) }
}

export function compositionReactDownload(project: Project, version: Version, entity: Entity, bindings: SemanticBindings = {},
  darkElevation?: DarkElevationStyles): ReactDownload {
  const owner = { kind: version.kind, entityId: version.entityId, versionId: version.id }
  const resolveMode = (mode: 'light' | 'dark') => exportNode(resolveComposition({
    ...project, foundations: { ...project.foundations, colours: resolveSemanticColours(project.foundations.colours, bindings, mode) },
  }, owner, mode === 'dark' ? darkElevation : undefined))
  const light = resolveMode('light')
  const hasDark = Object.values(bindings).some(binding => binding?.dark || binding?.darkDirect) || Object.keys(darkElevation ?? {}).length > 0
  const dark = hasDark ? resolveMode('dark') : light
  const slug = entity.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || entity.kind
  const versionSlug = version.number.replace(/[^a-z0-9.-]/gi, '-') || '1'
  const name = 'Polaris' + slug.split('-').map(part => part[0]?.toUpperCase() + part.slice(1)).join('')
  return {
    name: `${slug}-v${versionSlug}.tsx`,
    source: [
      "import { createElement, Fragment, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'",
      '',
      "type Arrangement = { flow: 'row' | 'column'; alignment: CSSProperties['alignItems']; gapPx: number }",
      'type Region = { id: string; base: Arrangement; responsive: readonly (Arrangement & { minWidthPx: number })[]; items: readonly Node[] }',
      "type Node = { element: 'button' | 'span'; content?: string; accessibleName?: string; styles: Record<string, string | number>; entityId: string; focus?: { colour: string; width: number; offset: number }; icon?: { src: string; position: 'Leading' | 'Trailing' | 'Both'; size: number; label?: string; colour?: string } } | { regions: readonly Region[] }",
      '',
      'const light: Node = ' + JSON.stringify(light, null, 2),
      'const dark: Node = ' + (hasDark ? JSON.stringify(dark, null, 2) : 'light'),
      '',
      'function subscribeToResize(listener: () => void) {',
      "  window.addEventListener('resize', listener)",
      "  return () => window.removeEventListener('resize', listener)",
      '}',
      '',
      'function renderNode(node: Node, width: number, onAction?: (entityId: string) => void, key?: string): ReactNode {',
      "  if ('element' in node) {",
      "    const button = node.element === 'button' ? { type: 'button', onClick: () => onAction?.(node.entityId) } : {}",
      '    const icon = node.icon',
      "    const graphic = icon ? createElement('span', { 'aria-hidden': true, style: { display: 'inline-block', width: icon.size, height: icon.size, background: icon.colour ?? 'currentColor', mask: 'url(' + JSON.stringify(icon.src) + ') center / contain no-repeat' } }) : null",
      "    const focus = node.focus",
      "    const style = { ...(icon ? { display: 'inline-flex', gap: 8, alignItems: 'center' } : {}), ...node.styles, ...(focus ? { '--polaris-focus-colour': focus.colour, '--polaris-focus-width': focus.width + 'px', '--polaris-focus-offset': focus.offset + 'px' } : {}) }",
      "    return createElement(node.element, { ...button, 'data-polaris-focus': focus ? '' : undefined, 'aria-label': node.content?.trim() ? undefined : node.accessibleName || icon?.label, style: style as CSSProperties, key }, icon?.position !== 'Trailing' && graphic, node.content, icon?.position !== 'Leading' && graphic)",
      '  }',
      "  return createElement('div', { key }, node.regions.map(region => {",
      '    const arrangement = [...region.responsive].reverse().find(rule => width >= rule.minWidthPx) ?? region.base',
      "    return createElement('div', { key: region.id, style: { display: 'flex', flexDirection: arrangement.flow, alignItems: arrangement.alignment, gap: arrangement.gapPx } },",
      '      region.items.map((item, index) => renderNode(item, width, onAction, String(index))))',
      '  }))',
      '}',
      '',
      "export type Props = { mode?: 'light' | 'dark'; width?: number; onAction?: (entityId: string) => void }",
      '',
      `export default function ${name}({ mode = 'light', width, onAction }: Props) {`,
      '  const viewportWidth = useSyncExternalStore(subscribeToResize, () => window.innerWidth, () => 0)',
      "  return createElement(Fragment, null,",
      "    createElement('style', null, '[data-polaris-focus]:focus-visible { outline: var(--polaris-focus-width) solid var(--polaris-focus-colour); outline-offset: var(--polaris-focus-offset); }'),",
      "    renderNode(mode === 'dark' ? dark : light, width ?? viewportWidth, onAction))",
      '}',
      '',
    ].join('\n'),
  }
}

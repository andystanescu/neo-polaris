import { foundationTokenLabel, foundationTokenPrefixes, type Category } from './catalogue.ts'
import { colourReactSource, resolveSemanticColours, type SemanticBindings } from './colours.ts'
import { resolveComposition, type ResolvedComposition } from './composition.ts'
import type { Foundations, FoundationValue } from './foundations.ts'
import type { Entity, Project, Version } from './project.ts'
import { openTypography, typographyReactSource, type TypographySettings } from './typography.ts'
import type { DarkElevationStyles } from './elevation.ts'
import { filterReactRuntime, filterTagReactSource, type FilterExportAssets } from './filter-tag-export.ts'
import { textInputReactRuntime, type TextInputExportAssets } from './text-input-export.ts'
import { componentStateBehaviour, openComponent, selectedComponentVersion, variantComponentStates, type ComponentCell } from './component-editor.ts'
import { cssComponentReactSource, type CssExportCombination } from './css-component-react-export.ts'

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

function exportNode(node: ResolvedComposition, embedIcon = true): object {
  const filter = compositionFilter(node)
  if (filter) return { filter }
  if (node.kind === 'component' && node.element.textInput) return { textInput: exportInputDesign(node.element.textInput) }
  if (node.kind === 'component') {
    const icon = node.element.icon
    return { ...node.element, ...(icon && !embedIcon ? { icon: { ...icon, src: undefined } } : {}), entityId: node.version.entityId }
  }
  if (node.kind === 'pattern' && node.segmented) return { segmented: node.segmented }
  return { regions: node.regions.map(region => ({ ...region, items: region.items.map(item => exportNode(item, embedIcon)) })) }
}

function exportInputDesign({ example: _example, ...design }: NonNullable<Extract<ResolvedComposition, { kind: 'component' }>['element']['textInput']>) {
  return design
}

function hasCompositionInput(node: ResolvedComposition): boolean {
  return node.kind === 'component' ? Boolean(node.element.textInput) : node.regions.some(region => region.items.some(hasCompositionInput))
}

const inputReactImports = "import { createElement, Fragment, useEffect, useId, useRef, useState, type CSSProperties, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type TextareaHTMLAttributes } from 'react'"

function compositionFilter(node: ResolvedComposition) {
  return node.kind === 'component' ? node.element.filter : node.kind === 'pattern' ? node.filter : undefined
}

function hasCompositionFilter(node: ResolvedComposition): boolean {
  return Boolean(compositionFilter(node)) || (node.kind !== 'component' && node.regions.some(region => region.items.some(hasCompositionFilter)))
}

export function compositionReactDownload(project: Project, version: Version, entity: Entity, bindings: SemanticBindings = {},
  darkElevation?: DarkElevationStyles, filterAssets?: FilterExportAssets, inputAssets?: TextInputExportAssets, inputCell?: ComponentCell,
  embedIcon = true): ReactDownload {
  const owner = { kind: version.kind, entityId: version.entityId, versionId: version.id }
  const hasDark = Object.values(bindings).some(binding => binding?.dark || binding?.darkDirect) || Object.keys(darkElevation ?? {}).length > 0
  const projectForMode = (mode: 'light' | 'dark'): Project => ({
    ...project, foundations: { ...project.foundations, colours: resolveSemanticColours(project.foundations.colours, bindings, mode) },
  })
  const slug = entity.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || entity.kind
  const versionSlug = version.number.replace(/[^a-z0-9.-]/gi, '-') || '1'
  const name = 'Polaris' + slug.split('-').map(part => part[0]?.toUpperCase() + part.slice(1)).join('')
  if (version.kind === 'component' && version.cssImport && !version.structure.presentation) {
    const settings = openComponent(version)
    const defaults = {
      variant: settings.variants.find(variant => variant === inputCell?.variant) ?? settings.variants[0]!,
      size: settings.sizes.find(size => size === inputCell?.size) ?? settings.sizes[0]!,
    }
    const designs = (mode: 'light' | 'dark'): CssExportCombination[] => {
      const themed = projectForMode(mode)
      const elevation = mode === 'dark' ? darkElevation : undefined
      return settings.variants.flatMap(variant => {
        const states = variantComponentStates(settings, variant)
        return settings.sizes.map(size => ({ variant, size, states: states.map(state => {
          const resolved = resolveComposition(themed, owner, elevation, { variant, size, state })
          if (resolved.kind !== 'component') throw new Error('CSS component could not be exported.')
          return { name: state, features: componentStateBehaviour(settings, state).split(' + '), element: resolved.element }
        }) }))
      })
    }
    const light = designs('light')
    const dark = hasDark ? designs('dark') : light
    return { name: `${slug}-v${versionSlug}.tsx`, source: cssComponentReactSource(name, entity.id, light, dark, defaults, embedIcon) }
  }
  const lightTree = resolveComposition(projectForMode('light'), owner)
  const darkTree = hasDark ? resolveComposition(projectForMode('dark'), owner, darkElevation) : lightTree
  const hasInput = hasCompositionInput(lightTree)
  if (hasInput && !inputAssets) throw new Error('Text Input export requires its stylesheet and icon assets.')
  if (lightTree.kind === 'component' && lightTree.element.textInput && darkTree.kind === 'component' && darkTree.element.textInput) {
    if (version.kind === 'component' && version.editor?.inputVariants) {
      const settings = openComponent(version)
      const designs = (mode: 'light' | 'dark') => Object.fromEntries(settings.variants.map(variant => {
        const states = variantComponentStates(settings, variant)
        const state = inputCell && states.includes(inputCell.state) && inputCell.variant === variant ? inputCell.state : states[0]!
        const cell = { variant, state, size: inputCell?.size ?? settings.sizes[0]! }
        const selected = selectedComponentVersion(version, cell)
        const candidate = { ...selected, properties: { ...selected.properties,
          inputState: { kind: 'text' as const, value: componentStateBehaviour(settings, state) } } }
        const resolved = resolveComposition({ ...project, versions: { ...project.versions, [version.id]: candidate },
          foundations: { ...project.foundations, colours: resolveSemanticColours(project.foundations.colours, bindings, mode) },
        }, owner)
        if (resolved.kind !== 'component' || !resolved.element.textInput) throw new Error('Text Input variant could not be exported.')
        return [variant, exportInputDesign(resolved.element.textInput)]
      }))
      return { name: `${slug}-v${versionSlug}.tsx`, source: [
        inputReactImports, textInputReactRuntime(inputAssets),
        'const light = ' + JSON.stringify(designs('light'), null, 2) + ' satisfies Record<string, InputDesign>',
        'const dark: typeof light = ' + (hasDark ? JSON.stringify(designs('dark'), null, 2) : 'light'),
        "export type Props = TextInputProps & { mode?: 'light' | 'dark'; variant?: keyof typeof light }",
        `export default function ${name}({ mode = 'light', variant = ${JSON.stringify(inputCell?.variant ?? settings.variants[0])}, ...options }: Props) {`,
        "  const design = (mode === 'dark' ? dark : light)[variant]",
        "  return createElement(Fragment, null, createElement('style', null, inputCss),",
        '    createElement(InputDesignField, { key: variant, design, options }))',
        '}', '',
      ].join('\n') }
    }
    return { name: `${slug}-v${versionSlug}.tsx`, source: [
      inputReactImports,
      textInputReactRuntime(inputAssets),
      'const light: InputDesign = ' + JSON.stringify(exportInputDesign(lightTree.element.textInput), null, 2),
      'const dark: InputDesign = ' + (hasDark ? JSON.stringify(exportInputDesign(darkTree.element.textInput), null, 2) : 'light'),
      "export type Props = TextInputProps & { mode?: 'light' | 'dark' }",
      `export default function ${name}({ mode = 'light', ...options }: Props) {`,
      "  return createElement(Fragment, null, createElement('style', null, inputCss),",
      "    createElement(InputDesignField, { design: mode === 'dark' ? dark : light, options }))",
      '}',
      '',
    ].join('\n') }
  }
  const lightFilter = compositionFilter(lightTree)
  const darkFilter = compositionFilter(darkTree)
  const hasFilter = hasCompositionFilter(lightTree)
  if (hasFilter && !filterAssets) throw new Error('Filter Tag export requires its stylesheet and icon assets.')
  if (lightFilter && darkFilter) {
    if (!filterAssets) throw new Error('Filter Tag export requires its stylesheet and icon assets.')
    return { name: `${slug}-v${versionSlug}.tsx`, source: filterTagReactSource(lightFilter, darkFilter, filterAssets) }
  }
  const light = exportNode(lightTree, embedIcon)
  const dark = hasDark ? exportNode(darkTree, embedIcon) : light
  return {
    name: `${slug}-v${versionSlug}.tsx`,
    source: [
      "import { createElement, Fragment, useId, useState, useSyncExternalStore, type CSSProperties, type ReactNode" +
        (hasInput ? ', useEffect, useRef, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type TextareaHTMLAttributes' : '') + " } from 'react'",
      '',
      ...(hasFilter && filterAssets ? ['const h = createElement', filterReactRuntime(filterAssets)] : []),
      ...(hasInput ? [textInputReactRuntime(inputAssets)] : []),
      "type Arrangement = { flow: 'row' | 'column'; alignment: CSSProperties['alignItems']; gapPx: number }",
      'type Region = { id: string; base: Arrangement; responsive: readonly (Arrangement & { minWidthPx: number })[]; items: readonly Node[] }',
      'type SegmentOption = { label: string; value: string; style: Record<string, string | number> }',
      "type Node = { element: 'button' | 'span'; content?: string; accessibleName?: string; segment?: true; segmentSelected?: boolean; styles: Record<string, string | number>; entityId: string; focus?: { colour: string; width: number; offset: number }; icon?: { src?: string; position: 'Leading' | 'Trailing' | 'Both'; size: number; label?: string; colour?: string } } | { regions: readonly Region[] } | { segmented: { label: string; track: CSSProperties; options: readonly SegmentOption[] } }" +
        (hasFilter ? ' | { filter: Design }' : '') + (hasInput ? ' | { textInput: InputDesign }' : ''),
      '',
      'const light: Node = ' + JSON.stringify(light, null, 2),
      'const dark: Node = ' + (hasDark ? JSON.stringify(dark, null, 2) : 'light'),
      '',
      'function subscribeToResize(listener: () => void) {',
      "  window.addEventListener('resize', listener)",
      "  return () => window.removeEventListener('resize', listener)",
      '}',
      '',
      'function SegmentGroup({ label, options, track, initial, value, state, onSelectionChange }: { label: string; options: readonly SegmentOption[]; track?: CSSProperties; initial: string; value?: string | undefined; state?: string | undefined; onSelectionChange?: ((value: string) => void) | undefined }) {',
      '  const id = useId()',
      '  const [selected, setSelected] = useState(initial)',
      "  return createElement('div', { role: 'radiogroup', 'aria-label': label, style: { display: 'inline-flex', flexWrap: 'wrap', gap: 2, padding: track ? 2 : 0, ...track } },",
      "    options.map(option => createElement('label', { key: option.value, 'data-polaris-segment': '', 'data-state': state },",
      "      createElement('input', { type: 'radio', name: id, value: option.value, checked: (value ?? selected) === option.value,",
      '        onChange: () => { setSelected(option.value); onSelectionChange?.(option.value) } }),',
      "      createElement('span', { style: option.style as CSSProperties }, option.label))))",
      '}',
      '',
      "const css = '[data-polaris-focus]:focus-visible { outline: var(--polaris-focus-width) solid var(--polaris-focus-colour); outline-offset: var(--polaris-focus-offset); }' +",
      "  '[data-polaris-segment] { position: relative; display: flex; cursor: pointer; } [data-polaris-segment] > input { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }' +",
      "  '[data-polaris-segment] > span { display: flex; align-items: center; justify-content: center; box-sizing: border-box; border: 1px solid transparent; white-space: nowrap; color: var(--polaris-segment-rest-text); }' +",
      "  '[data-polaris-segment]:is(:hover, [data-state=hover]) > span { background: var(--polaris-segment-hover-fill); color: var(--polaris-segment-text); } [data-polaris-segment] > input:checked + span { border-color: var(--polaris-segment-border); background: var(--polaris-segment-fill); color: var(--polaris-segment-text); box-shadow: var(--polaris-segment-shadow); }' +",
      "  '[data-polaris-segment]:is(:hover, [data-state=hover]) > input:checked + span { border-color: var(--polaris-segment-hover-border); } [data-polaris-segment] > input:focus-visible + span, [data-polaris-segment][data-state=focus] > span { outline: 2px solid var(--polaris-segment-focus); }' +",
      "  '@media (forced-colors: active) { [data-polaris-segment] > input:checked + span { border-color: Highlight; } [data-polaris-segment] > input:focus-visible + span { outline-color: Highlight; } }'",
      '',
      'function renderNode(node: Node, width: number, onAction?: (entityId: string) => void, key?: string, onSelectionChange?: (value: string) => void, segment?: { label?: string | undefined; selected?: boolean | undefined; state?: string | undefined; iconSrc?: string | undefined }): ReactNode {',
      ...(hasFilter ? ["  if ('filter' in node) return createElement(FilterDesign, { design: node.filter, key })"] : []),
      ...(hasInput ? ["  if ('textInput' in node) return createElement(InputDesignField, { design: node.textInput, key })"] : []),
      "  if ('segmented' in node) return createElement(SegmentGroup, { ...node.segmented, initial: '0', key, onSelectionChange })",
      "  if ('element' in node) {",
      "    if (node.segment) { const label = segment?.label || node.content || 'Segment'; const value = segment?.selected === undefined ? undefined : segment.selected ? 'selected' : ''; return createElement(SegmentGroup, { label, options: [{ label, value: 'selected', style: node.styles }], initial: node.segmentSelected ? 'selected' : '', value, state: segment?.state?.toLowerCase(), key, onSelectionChange }) }",
      "    const button = node.element === 'button' ? { type: 'button', onClick: () => onAction?.(node.entityId) } : {}",
      '    const icon = node.icon',
      '    const iconSrc = segment?.iconSrc ?? icon?.src',
      "    const graphic = icon && iconSrc ? createElement('span', { 'aria-hidden': true, style: { display: 'inline-block', width: icon.size, height: icon.size, background: icon.colour ?? 'currentColor', mask: 'url(' + JSON.stringify(iconSrc) + ') center / contain no-repeat' } }) : null",
      "    const focus = node.focus",
      "    const style = { ...(graphic ? { display: 'inline-flex', gap: 8, alignItems: 'center' } : {}), ...node.styles, ...(focus ? { '--polaris-focus-colour': focus.colour, '--polaris-focus-width': focus.width + 'px', '--polaris-focus-offset': focus.offset + 'px' } : {}) }",
      "    return createElement(node.element, { ...button, 'data-polaris-focus': focus ? '' : undefined, 'aria-label': node.content?.trim() ? undefined : node.accessibleName || icon?.label, style: style as CSSProperties, key }, icon?.position !== 'Trailing' && graphic, node.content, icon?.position !== 'Leading' && graphic)",
      '  }',
      "  return createElement('div', { key }, node.regions.map(region => {",
      '    const arrangement = [...region.responsive].reverse().find(rule => width >= rule.minWidthPx) ?? region.base',
      "    return createElement('div', { key: region.id, style: { display: 'flex', flexDirection: arrangement.flow, alignItems: arrangement.alignment, gap: arrangement.gapPx } },",
      '      region.items.map((item, index) => renderNode(item, width, onAction, String(index), onSelectionChange)))',
      '  }))',
      '}',
      '',
      "export type Props = { mode?: 'light' | 'dark'; width?: number; onAction?: (entityId: string) => void; onSelectionChange?: (value: string) => void; label?: string; selected?: boolean; state?: 'Default' | 'Hover' | 'Focus'; iconSrc?: string }",
      '',
      `export default function ${name}({ mode = 'light', width, onAction, onSelectionChange, label, selected, state, iconSrc }: Props) {`,
      '  const viewportWidth = useSyncExternalStore(subscribeToResize, () => window.innerWidth, () => 0)',
      "  return createElement(Fragment, null,",
      "    createElement('style', null, css" + (hasInput ? ' + inputCss' : '') + '),',
      "    renderNode(mode === 'dark' ? dark : light, width ?? viewportWidth, onAction, undefined, onSelectionChange, { label, selected, state, iconSrc }))",
      '}',
      '',
    ].join('\n'),
  }
}

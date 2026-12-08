import { filterDemoTopics, type FilterPresentation } from './filter-tag-design.ts'

export type FilterExportAssets = { css: string; check: string; remove: string; chevron: string }

export function portableFilterCss(assets: FilterExportAssets) {
  const svg = (source: string) => `url("data:image/svg+xml,${encodeURIComponent(source)}")`
  return assets.css.replace("url('./assets/icon-tag-check.svg')", svg(assets.check))
    .replace("url('./assets/icon-tag-x.svg')", svg(assets.remove))
    .replace("url('./assets/icon-tag-chevron.svg')", svg(assets.chevron))
}

export function filterReactRuntime(assets: FilterExportAssets) {
  return `type Topic = { id: string; label: string; count?: number }
type FilterProps = {
  mode?: 'light' | 'dark'
  label?: string
  count?: number
  showCount?: boolean
  size?: 'Medium' | 'Large'
  selected?: boolean
  kind?: 'Tag' | 'More'
  state?: 'Default' | 'Hover' | 'Focus' | 'Pressed' | 'Disabled'
  expanded?: boolean
  controls?: string
  onExpandedChange?: (expanded: boolean) => void
  onSelectedChange?: (selected: boolean) => void
  layout?: 'Wrapped' | 'Collapsed'
  topics?: readonly Topic[]
  selectedIds?: readonly string[]
  onFiltersChange?: (selectedIds: string[]) => void
  resultCount?: number
  totalCount?: number
}

type Style = Record<string, string | number>
type Design = { group: boolean; label: string; style: Style; countStyle: CSSProperties; resultStyle: CSSProperties;
  count?: number; moreLabel: string; selected: boolean; more: boolean; collapsed: boolean; tag?: Design; medium: Style; large: Style; staticLabel?: true }
const filterCss = ${JSON.stringify(portableFilterCss(assets))}
const sample = ${JSON.stringify(filterDemoTopics)}

function Tag({ label, selected, count, state, style, countStyle, onClick, disclosure }: {
  label: string; selected: boolean; count?: number | undefined; state?: string | undefined
  style: CSSProperties; countStyle: CSSProperties; onClick: () => void
  disclosure?: { expanded: boolean; controls?: string | undefined }
}) {
  const disabled = state === 'disabled'
  const more = Boolean(disclosure)
  return h('button', { type: 'button', className: 'filter-tag', style, disabled, 'data-disabled': disabled,
    'data-selected': !more && selected, 'data-preview-state': state, 'aria-pressed': more ? undefined : selected,
    'aria-expanded': disclosure?.expanded, 'aria-controls': disclosure?.controls, onClick },
    !more && selected && h('span', { className: 'filter-tag-marker', 'aria-hidden': true }),
    h('span', { className: 'filter-tag-label' }, label),
    count !== undefined && h('span', { className: 'filter-tag-count', style: countStyle }, count),
    more && h('span', { className: 'filter-tag-chevron', 'aria-hidden': true }))
}

function FilterDesign({ design, ...props }: FilterProps & { design: Design }) {
  const id = useId()
  const [pressed, setPressed] = useState(design.selected)
  const [open, setOpen] = useState(false)
  const [filters, setFilters] = useState(props.topics ? [] : ['0', '1'])
  const selected = props.selected ?? pressed
  const expanded = props.expanded ?? open
  function setExpanded(next: boolean) { setOpen(next); props.onExpandedChange?.(next) }
  const stylesheet = h('style', null, filterCss)
  if (!design.group) {
    const more = props.kind ? props.kind === 'More' : design.more
    const style: Record<string, string | number> = { ...design.style }
    if (props.size) {
      const available = props.size === 'Large' ? design.large : design.medium
      if (available) Object.assign(style, available)
    }
    const count = props.showCount === false ? undefined : props.count ?? design.count
    if (design.staticLabel) return h(Fragment, null, stylesheet, h('span', { className: 'filter-tag', style: style as CSSProperties },
      h('span', { className: 'filter-tag-label' }, props.label ?? design.label),
      count !== undefined && h('span', { className: 'filter-tag-count', style: design.countStyle }, count)))
    const demo = more && !props.controls && !props.onExpandedChange
    return h(Fragment, null, stylesheet, h(Tag, { label: props.label ?? (more ? design.moreLabel : design.label),
      selected, count: more ? undefined : count, state: props.state?.toLowerCase(), style: style as CSSProperties, countStyle: design.countStyle,
      onClick: () => { if (more) setExpanded(!expanded); else { setPressed(!selected); props.onSelectedChange?.(!selected) } },
      ...(more ? { disclosure: { expanded, controls: props.controls ?? (demo ? id : undefined) } } : {}) }),
      demo && h('div', { id, hidden: !expanded }, 'Additional filters'))
  }
  const topics = props.topics ?? sample
  const ids = props.selectedIds ?? filters
  const collapsed = props.layout ? props.layout === 'Collapsed' : design.collapsed
  const visible = topics.filter((topic, index) => index < 6 || ids.includes(topic.id))
  const hidden = topics.length - visible.length
  const tag = design.tag ?? design
  const update = (next: string[]) => { setFilters(next); props.onFiltersChange?.(next) }
  const count = props.resultCount ?? (!props.topics ? ids.length ? new Set(sample.filter(topic => ids.includes(topic.id)).flatMap(topic => topic.articles)).size : 34 : undefined)
  const total = props.totalCount ?? (props.topics ? undefined : 34)
  const status = count === undefined ? '' : total === undefined ? count + ' results' : 'Showing ' + count + ' of ' + total + ' articles'
  const appearance = { style: tag.style as CSSProperties, countStyle: tag.countStyle }
  return h(Fragment, null, stylesheet, h('div', { className: 'filter-tag-group', role: 'group', 'aria-labelledby': id + '-label', style: design.style as CSSProperties },
    h('div', { className: 'filter-tag-group-header' }, h('span', { className: 'filter-tag-group-title', id: id + '-label' }, props.label ?? design.label),
      h('span', { className: 'filter-tag-group-results', 'aria-live': 'polite', 'aria-atomic': true, style: design.resultStyle }, status)),
    h('div', { className: 'filter-tag-group-options', id }, h(Tag, { ...appearance, label: 'All', selected: ids.length === 0, onClick: () => update([]) }),
      (collapsed && !expanded ? visible : topics).map(topic => h(Tag, { ...appearance, key: topic.id, label: topic.label,
        count: topic.count, selected: ids.includes(topic.id), onClick: () => update(ids.includes(topic.id) ? ids.filter(value => value !== topic.id) : [...ids, topic.id]) })),
      collapsed && hidden > 0 && h(Tag, { ...appearance, label: expanded ? 'Show fewer' : hidden + ' more', selected: false,
        disclosure: { expanded, controls: id }, onClick: () => setExpanded(!expanded) }))))
}
`
}

export function filterTagReactSource(light: FilterPresentation, dark: FilterPresentation, assets: FilterExportAssets) {
  return `import { createElement as h, Fragment, useId, useState, type CSSProperties } from 'react'

${filterReactRuntime(assets)}
const light: Design = ${JSON.stringify(light, null, 2)}
const dark: Design = ${JSON.stringify(dark, null, 2)}

export type Props = FilterProps

export default function PolarisFilter({ mode = 'light', ...props }: Props) {
  return h(FilterDesign, { ...props, design: mode === 'dark' ? dark : light })
}
`
}

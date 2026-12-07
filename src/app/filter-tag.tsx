import { useId, type CSSProperties } from 'react'
import './filter-tag.css'

type FilterTagProps = {
  label: string
  size?: 'medium' | 'large'
  onClick: () => void
  style?: CSSProperties | undefined
  countStyle?: CSSProperties | undefined
  previewState?: string | undefined
  specimen?: boolean
} & (
  | { kind?: 'tag'; selected: boolean; count?: number; disabledReason?: string }
  | { kind: 'more'; expanded: boolean; controls: string }
)

export function FilterTag(props: FilterTagProps) {
  const id = useId()
  const { label, size = 'medium', onClick, style, countStyle, previewState, specimen } = props
  const more = props.kind === 'more'
  const count = more ? undefined : props.count
  const disabledReason = more ? undefined : props.disabledReason
  const description = [count === undefined ? '' : `${count} ${count === 1 ? 'item' : 'items'}`, disabledReason].filter(Boolean).join('. ')
  const content = <>
    {!more && props.selected && <span className="filter-tag-marker" aria-hidden="true" />}
    <span className="filter-tag-label" title={label.length > 32 ? label : undefined}>{label}</span>
    {count !== undefined && <span className="filter-tag-count" style={countStyle} aria-hidden="true">{count}</span>}
    {more && <span className="filter-tag-chevron" aria-hidden="true" />}
    {description && !specimen && <span className="sr-only" id={id}>{description}</span>}
  </>
  const state = { className: 'filter-tag', style, 'data-size': size, 'data-preview-state': previewState,
    'data-selected': !more && props.selected, 'data-more': more, 'data-disabled': Boolean(disabledReason || previewState === 'disabled') }
  if (specimen) return <span {...state}>{content}</span>
  return <button type="button" {...state} aria-label={label} disabled={previewState === 'disabled'}
    aria-describedby={description ? id : undefined} aria-disabled={disabledReason ? true : undefined}
    aria-pressed={more ? undefined : props.selected} aria-expanded={more ? props.expanded : undefined}
    aria-controls={more ? props.controls : undefined} onClick={disabledReason ? undefined : onClick}>{content}</button>
}

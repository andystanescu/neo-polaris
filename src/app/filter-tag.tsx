import { useId } from 'react'
import './filter-tag.css'

type FilterTagProps = {
  label: string
  size?: 'medium' | 'large'
  onClick: () => void
} & (
  | { kind?: 'tag'; selected: boolean; count?: number; disabledReason?: string }
  | { kind: 'more'; expanded: boolean; controls: string }
)

export function FilterTag(props: FilterTagProps) {
  const id = useId()
  const { label, size = 'medium', onClick } = props
  const more = props.kind === 'more'
  const count = more ? undefined : props.count
  const disabledReason = more ? undefined : props.disabledReason
  const description = [count === undefined ? '' : `${count} ${count === 1 ? 'item' : 'items'}`, disabledReason].filter(Boolean).join('. ')
  return <button type="button" className="filter-tag" data-size={size} aria-label={label}
    aria-describedby={description ? id : undefined} aria-disabled={disabledReason ? true : undefined}
    aria-pressed={more ? undefined : props.selected} aria-expanded={more ? props.expanded : undefined}
    aria-controls={more ? props.controls : undefined} onClick={disabledReason ? undefined : onClick}>
    {!more && props.selected && <span className="filter-tag-marker" aria-hidden="true" />}
    <span className="filter-tag-label" title={label.length > 32 ? label : undefined}>{label}</span>
    {count !== undefined && <span className="filter-tag-count" aria-hidden="true">{count}</span>}
    {more && <span className="filter-tag-chevron" aria-hidden="true" />}
    {description && <span className="sr-only" id={id}>{description}</span>}
  </button>
}

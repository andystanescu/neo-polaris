import { useId, useState } from 'react'
import { filterDemoTopics, type FilterPresentation } from '../domain/filter-tag-design.ts'
import { FilterTag } from './filter-tag.tsx'

export function FilterTagPreview({ design, interactive, state }: { design: FilterPresentation; interactive: boolean; state?: string }) {
  const id = useId()
  const [selected, setSelected] = useState(design.selected)
  const [expanded, setExpanded] = useState(false)
  if (design.group) return <FilterTagGroupPreview design={design} interactive={interactive} />
  const props = { style: design.style, countStyle: design.countStyle, previewState: state, specimen: !interactive }
  return design.more ? <>
    <FilterTag {...props} kind="more" label={design.moreLabel} expanded={expanded} controls={id} onClick={() => setExpanded(value => !value)} />
    {interactive && <div id={id} hidden={!expanded}><FilterTag label="Design Systems" selected={false} onClick={() => setExpanded(false)} {...props} /></div>}
  </> : <FilterTag {...props} label={design.label} selected={interactive ? selected : design.selected}
    {...(design.count === undefined ? {} : { count: design.count })} onClick={() => setSelected(value => !value)} />
}

function FilterTagGroupPreview({ design, interactive }: { design: FilterPresentation; interactive: boolean }) {
  const id = useId()
  const [selected, setSelected] = useState(['0', '1'])
  const [expanded, setExpanded] = useState(false)
  const visible = filterDemoTopics.slice(0, 6).concat(filterDemoTopics.slice(6).filter(topic => selected.includes(topic.id)))
  const hidden = filterDemoTopics.filter(topic => !visible.includes(topic))
  const count = selected.length ? new Set(filterDemoTopics.filter(topic => selected.includes(topic.id)).flatMap(topic => topic.articles)).size : 34
  const tag = design.tag ?? design
  const props = { style: tag.style, countStyle: tag.countStyle, specimen: !interactive }
  const render = (topic: typeof filterDemoTopics[number]) => <FilterTag {...props} key={topic.id} label={topic.label} count={topic.count}
    selected={selected.includes(topic.id)} onClick={() => setSelected(current => current.includes(topic.id)
      ? current.filter(id => id !== topic.id) : [...current, topic.id])} />
  return <div className="filter-tag-group" role={interactive ? 'group' : undefined} aria-labelledby={interactive ? `${id}-heading` : undefined} style={design.style}>
    <div className="filter-tag-group-header">
      <span id={`${id}-heading`} className="filter-tag-group-title">{design.label}</span>
      <span className="filter-tag-group-results" aria-live={interactive ? 'polite' : undefined} aria-atomic={interactive || undefined}
        style={design.resultStyle}>Showing {count} of 34 articles</span>
    </div>
    <div className="filter-tag-group-options" id={id}>
      <FilterTag {...props} label="All" selected={!selected.length} onClick={() => setSelected([])} />
      {(!design.collapsed || expanded ? filterDemoTopics : visible).map(render)}
      {design.collapsed && hidden.length > 0 && <FilterTag {...props} kind="more" label={expanded ? 'Show fewer' : `${hidden.length} more`}
        expanded={expanded} controls={id} onClick={() => setExpanded(value => !value)} />}
    </div>
  </div>
}

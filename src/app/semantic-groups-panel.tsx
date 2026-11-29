import { useId, useRef, useState, type FormEvent } from 'react'
import { tokenCount, type semanticColourGroups } from '../domain/semantic-colour-groups.ts'
import { SelectInput, TextInput } from './form-fields.tsx'
import { PaletteList, PaletteOption, PalettePanel, PalettePanelAction } from './palette-panel.tsx'

export function SemanticGroupsPanel({ data, total, selected, onSelect, onAdd }: {
  data: ReturnType<typeof semanticColourGroups>; total: number; selected: string
  onSelect: (id: string) => void; onAdd: (prefix: string, name: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<{ field: 'name' | 'prefix'; message: string }>()
  const addButton = useRef<HTMLButtonElement>(null)
  const viewsId = useId()
  const { groups, needsAttention, unmapped, unused, patternsOnly } = data
  const entries = groups.map(group => ({ id: `group:${group.prefix}`, name: group.name, review: group.review,
    detail: `${group.prefix ? group.prefix + '/ · ' : ''}${tokenCount(group.tokens.length)}` }))
  const views = [
    { id: 'attention', name: 'Needs attention', review: needsAttention.length,
      detail: `${tokenCount(needsAttention.length)} · ${unmapped} unmapped` },
    { id: 'unused', name: 'Unused', review: 0,
      detail: `${unused.length - patternsOnly} unused · ${patternsOnly} in patterns only` },
  ]

  function addGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const prefix = String(form.get('prefix') ?? '').trim().toLowerCase().replace(/\/$/, '')
    if (!name) {
      setError({ field: 'name', message: 'Enter a group name.' })
      return
    }
    if (!/^[a-z][a-z0-9_-]*$/.test(prefix) || groups.some(group => group.prefix === prefix)) {
      setError({ field: 'prefix', message: 'Enter a unique prefix, such as chart/.' })
      return
    }
    onAdd(prefix, name)
    setAdding(false)
    setError(undefined)
    addButton.current?.focus()
  }

  function renderOptions(options: typeof entries) {
    const focused = options.find(option => option.id === selected) ?? options[0]
    return options.map(option => <PaletteOption key={option.id} name={option.name} detail={option.detail}
      badge={option.review > 0 && <span className="setup-badge semantic-review-badge">{option.review}</span>}
      accessibleBadge={option.review ? `${option.review} to review` : undefined}
      selected={option.id === selected} focused={option.id === focused?.id} onSelect={() => onSelect(option.id)} />)
  }

  return <PalettePanel title="Groups" className="semantic-groups-panel"
    action={<span className="setup-badge semantic-token-count">{tokenCount(total)}</span>}>
    {headingId => <>
      <div className="semantic-groups-select">
        <SelectInput label="Group or view" value={selected} onChange={event => onSelect(event.currentTarget.value)}>
          {!entries.length && <option value="">No groups yet</option>}
          {entries.length > 0 && <optgroup label="Groups">{entries.map(option =>
            <option key={option.id} value={option.id}>{option.name} · {option.detail}{option.review ? ` · ${option.review} to review` : ''}</option>)}</optgroup>}
          <optgroup label="Views">{views.map(option =>
            <option key={option.id} value={option.id}>{option.name} · {option.detail}</option>)}</optgroup>
        </SelectInput>
      </div>
      {entries.length > 0 && <PaletteList labelledBy={headingId} className="semantic-group-list">{renderOptions(entries)}</PaletteList>}
      <PalettePanelAction buttonRef={addButton} label="Add group" expanded={adding} onClick={() => {
        setAdding(!adding)
        setError(undefined)
      }} />
      {adding && <form className="palette-form" onSubmit={addGroup}>
        <TextInput label="Group name" name="name" required autoFocus error={error?.field === 'name' ? error.message : undefined} />
        <TextInput label="Prefix" name="prefix" required placeholder="chart/" error={error?.field === 'prefix' ? error.message : undefined} />
        <button className="onboarding-button" type="submit">Create group</button>
      </form>}
      <h3 id={viewsId} className="semantic-views-heading">Views</h3>
      <PaletteList labelledBy={viewsId} className="semantic-group-list">{renderOptions(views)}</PaletteList>
      <p className="semantic-groups-help">Groups follow the token prefix. A new group adds a prefix, such as chart/, and starts empty.</p>
    </>}
  </PalettePanel>
}

import { useState } from 'react'
import type { ColourHistory } from '../domain/colours.ts'
import { OptionChip } from './option-chip.tsx'
import { VersionPicker } from './version-picker.tsx'

const filters = ['All', 'Added', 'Changed', 'Removed'] as const

export function VersionHistory({ entries, onRestore }: {
  entries: readonly ColourHistory[]; onRestore: (revision: ColourHistory) => void
}) {
  const [selected, setSelected] = useState('0')
  const [filter, setFilter] = useState<typeof filters[number]>('All')
  const index = Math.min(Number(selected), entries.length - 1)
  const current = entries[index]
  if (!current) return <p>No saved colour changes yet.</p>
  const previous = entries[index + 1]?.colours ?? {}
  const names = [...new Set([...Object.keys(current.colours), ...Object.keys(previous)])].sort()
  const changes = names.flatMap(name => {
    const key = name as keyof typeof current.colours
    const from = previous[key], to = current.colours[key]
    if (from === to) return []
    const type = from === undefined ? 'Added' : to === undefined ? 'Removed' : 'Changed'
    return filter === 'All' || filter === type ? [{ name, from, to, type }] : []
  })
  return <div className="reuse-editor">
    <VersionPicker label="Saved revision" versions={entries.map((entry, i) => ({
      id: String(i), label: new Date(entry.savedAt).toLocaleString(),
    }))} selected={String(index)} onChange={setSelected} />
    <button className="onboarding-button colour-restore-trigger" type="button" onClick={() => onRestore(current)}>
      Restore this version
    </button>
    <div className="reuse-filter" role="group" aria-label="Filter changes">
      {filters.map(value => <OptionChip key={value} label={value} selected={value === filter} onSelect={() => setFilter(value)} />)}
    </div>
    {changes.length ? <div className="colour-table-wrap"><table aria-label="Changes from the preceding revision">
      <thead><tr><th scope="col">Token</th><th scope="col">Change</th><th scope="col">Previous</th><th scope="col">Saved</th></tr></thead>
      <tbody>{changes.map(change => <tr key={change.name}><th scope="row">{change.name}</th>
        <td>{change.type}</td><td>{change.from ?? '—'}</td><td>{change.to ?? '—'}</td></tr>)}</tbody>
    </table></div> : <p>No matching changes.</p>}
    {!entries[index + 1] && <p className="shade-note">This is the first recorded colour revision.</p>}
  </div>
}

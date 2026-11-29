import { SelectInput } from './form-fields.tsx'

export type VersionOption = { id: string; label: string }

export function VersionPicker({ label, versions, selected, onChange }: {
  label: string; versions: readonly VersionOption[]; selected: string; onChange: (id: string) => void
}) {
  return <SelectInput label={label} value={selected} onChange={event => onChange(event.currentTarget.value)}>
    {versions.map(version => <option key={version.id} value={version.id}>{version.label}</option>)}
  </SelectInput>
}

import check from './assets/icon-check.svg'

export function OptionChip({ label, selected, onSelect, disabled, radio }: {
  label: string; selected: boolean; onSelect: () => void; disabled?: boolean; radio?: boolean
}) {
  return <button className="option-chip" type="button" aria-pressed={radio ? undefined : selected} disabled={disabled}
    role={radio ? 'radio' : undefined} aria-checked={radio ? selected : undefined} tabIndex={radio ? (selected ? 0 : -1) : undefined}
    onClick={onSelect}>
    {selected && <img src={check} alt="" width="16" height="16" />}{label}
  </button>
}

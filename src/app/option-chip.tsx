import check from './assets/icon-check.svg'

export function OptionChip({ label, selected, onSelect, disabled }: {
  label: string; selected: boolean; onSelect: () => void; disabled?: boolean
}) {
  return <button className="option-chip" type="button" aria-pressed={selected} disabled={disabled} onClick={onSelect}>
    {selected && <img src={check} alt="" width="16" height="16" />}{label}
  </button>
}

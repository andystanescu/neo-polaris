import type { ReactNode } from 'react'

export function Switch({ label, checked, onChange, disabled, hidden, className, previewFocus, thumbIcon, showTrack = true, showThumb = true }: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  hidden?: boolean
  className?: string
  previewFocus?: boolean
  thumbIcon?: ReactNode
  showTrack?: boolean
  showThumb?: boolean
}) {
  return <button type="button" role="switch" className={className ? `check-field ${className}` : 'check-field'}
    aria-checked={checked} aria-label={!label ? 'Toggle setting' : undefined} disabled={disabled} hidden={hidden} data-preview-focus={previewFocus || undefined}
    onClick={() => onChange(!checked)}>
    {label && <span>{label}</span>}{showTrack && <span className="switch-track" data-hide-thumb={!showThumb || undefined} aria-hidden="true">
      {showThumb && thumbIcon && <span className="switch-thumb-icon">{thumbIcon}</span>}
    </span>}
  </button>
}

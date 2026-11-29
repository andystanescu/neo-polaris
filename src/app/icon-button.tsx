import { useId, type ComponentPropsWithRef } from 'react'
import { Tooltip } from './tooltip.tsx'

export function IconButton({ label, disabled, disabledReason, children, variant, ...props }: Omit<ComponentPropsWithRef<'button'>, 'type'> & {
  label: string; disabledReason?: string; variant?: 'tertiary' | 'destructive'
}) {
  const id = useId()
  const reason = disabled && disabledReason
  return <Tooltip id={id} label={reason || label}>
    <button {...props} className={variant ? 'polaris-icon-button onboarding-button' : 'polaris-icon-button'}
      data-tertiary={variant === 'tertiary' || undefined} data-destructive={variant === 'destructive' || undefined}
      type="button" aria-label={label}
      aria-describedby={reason ? id : undefined} aria-disabled={reason ? true : undefined}
      disabled={disabled && !reason} onClick={disabled ? undefined : props.onClick}>{children}</button>
  </Tooltip>
}

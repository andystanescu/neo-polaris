import type { summariseBackgroundContrast } from '../domain/semantic-colour-groups.ts'

export function BackgroundContrastSummary({ summary }: { summary: ReturnType<typeof summariseBackgroundContrast> }) {
  const { failures, passed, unavailable } = summary
  let message = 'No background pairings to check.'
  if (passed) message = failures.length ? 'All other evaluated background pairings pass WCAG AA.'
    : unavailable ? 'All evaluated background pairings pass WCAG AA.' : 'All background pairings pass WCAG AA.'
  else if (failures.length) message = 'No evaluated background pairings pass WCAG AA.'
  else if (unavailable) message = ''

  return <p className="shade-note">{message}{unavailable > 0 && `${message ? ' ' : ''}${unavailable} ${unavailable === 1 ? 'pairing' : 'pairings'} could not be checked.`}</p>
}

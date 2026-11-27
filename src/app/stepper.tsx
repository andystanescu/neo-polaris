import check from './assets/icon-check.svg'

export type Step = { id: string; label: string }

export function Stepper({ steps, current, label }: { steps: readonly Step[]; current: string; label: string }) {
  const position = steps.findIndex(step => step.id === current)
  return <nav className="polaris-stepper" aria-label={label}>
    <ol role="list">{steps.map((step, index) => {
      const done = position > index
      return <li key={step.id} role="listitem" aria-current={index === position ? 'step' : undefined} data-done={done}>
        <span className="stepper-number" aria-hidden="true">
          {done ? <img src={check} width={16} height={16} alt="" /> : index + 1}
        </span>
        <span className="stepper-label">{step.label}{done && <span className="sr-only"> done</span>}</span>
      </li>
    })}</ol>
    <span className="stepper-compact" aria-hidden="true">Step {position + 1} of {steps.length}</span>
  </nav>
}

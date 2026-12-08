import { useId, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { componentStateHas, type ComponentBehaviours, type ComponentType } from '../domain/component-states.ts'
import './component-family-preview.css'

export const additionalComponentTypes: ReadonlySet<ComponentType> = new Set([
  'Choice Control', 'Select', 'Tab', 'Card', 'Badge', 'Message', 'Dialog', 'Tooltip', 'File Upload', 'Progress', 'Skeleton', 'Avatar',
])

type SpecimenProps = {
  type: ComponentType; label: string; content: ReactNode; state: string; style: CSSProperties
  behaviours: ComponentBehaviours; disabled: boolean; selected: boolean; interaction?: HTMLAttributes<HTMLElement> | undefined
  onPreviewState?: ((state: string | undefined) => void) | undefined
}

export function ComponentFamilyPreview({ type, label, content, state, style, behaviours, disabled, selected, interaction, onPreviewState }: SpecimenProps) {
  const has = (feature: string) => componentStateHas(state, feature)
  const id = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const [choice, setChoice] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [fileNames, setFileNames] = useState('')
  const [searching, setSearching] = useState(false)
  const isExpanded = interaction?.['aria-expanded'] ?? (has('expanded') || has('open'))
  const options = ['Option one', 'Option two', 'Option three'].filter(option => option.toLowerCase().includes(query.toLowerCase()))
  const surface = { className: 'component-family-specimen', 'data-family': type,
    'data-family-state': state, 'data-selected': selected || undefined, style }
  const trigger = (body: ReactNode, details: React.ButtonHTMLAttributes<HTMLButtonElement> = {}) => interaction
    ? <button {...interaction} {...surface} {...details} type="button" disabled={disabled}>{body}</button>
    : <span {...surface}>{body}</span>
  const dismiss = (feature: string) => () => onPreviewState?.(has(feature) ? 'visible' : feature)

  switch (type) {
    case 'Choice Control':
      return trigger(<><span className="family-choice-indicator" data-radio={behaviours.radio || undefined} aria-hidden="true">
        {has('mixed') ? '−' : selected ? behaviours.radio ? '●' : '✓' : ''}
      </span>{content}</>, { role: behaviours.radio ? 'radio' : 'checkbox', 'aria-checked': has('mixed') ? 'mixed' : selected })
    case 'Select':
      return <div className="family-preview-stack">
        {trigger(<>{choice.join(', ') || content}<span aria-hidden="true">⌄</span></>,
          { 'aria-haspopup': 'listbox', 'aria-controls': isExpanded ? id : undefined })}
        {interaction && isExpanded && <div className="family-preview-panel" onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            event.currentTarget.parentElement?.querySelector('button')?.click()
            event.currentTarget.parentElement?.querySelector('button')?.focus()
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            const choices = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'))
            const current = choices.indexOf(document.activeElement as HTMLButtonElement)
            const index = event.key === 'ArrowDown' ? current + 1 : current < 0 ? choices.length - 1 : current - 1
            choices[Math.max(0, Math.min(index, choices.length - 1))]?.focus()
            event.preventDefault()
          }
        }}>
          {behaviours.searchable && <input type="search" aria-label="Filter options" value={query} onChange={event => {
            const next = event.currentTarget.value
            setQuery(next)
            setSearching(true)
            onPreviewState?.(['Option one', 'Option two', 'Option three'].some(option => option.toLowerCase().includes(next.toLowerCase()))
              ? undefined : 'no results')
          }} />}
          {has('loading') ? <span role="status">Loading options…</span>
            : has('error') ? <span role="status">Options unavailable</span>
              : !options.length || (has('no results') && !searching) ? <span role="status">No results</span>
                : <div id={id} role="listbox" aria-label={label} aria-multiselectable={behaviours.multiple || undefined}>
                  {options.map(option => <button key={option} type="button" role="option" aria-selected={choice.includes(option)}
                    onClick={event => {
                      setChoice(previous => behaviours.multiple
                        ? previous.includes(option) ? previous.filter(item => item !== option) : [...previous, option] : [option])
                      if (!behaviours.multiple) {
                        const control = event.currentTarget.closest('.family-preview-stack')?.querySelector('button')
                        control?.click()
                        control?.focus()
                      }
                    }}>{option}</button>)}
                </div>}
        </div>}
      </div>
    case 'Tab':
      return <div className="family-preview-stack">
        {interaction ? <div role="tablist" aria-label={label}>{trigger(content, {
          id: id + '-tab', role: 'tab', 'aria-selected': selected, 'aria-controls': id,
        })}</div> : trigger(content)}
        {interaction && selected && <div id={id} role="tabpanel" aria-labelledby={id + '-tab'} className="family-preview-panel">{label} panel</div>}
      </div>
    case 'Card':
      return behaviours.actionable || behaviours.selectable ? trigger(<strong>{content}</strong>) : <span {...surface}><strong>{content}</strong></span>
    case 'Badge':
      return <span {...surface}>{content}</span>
    case 'Message':
      return <span {...surface} role={interaction && !has('dismissed') ? 'status' : undefined}>
        {has('dismissed') ? 'Dismissed' : content}
        {interaction && behaviours.dismissible && <button type="button" {...interaction} onClick={dismiss('dismissed')}>
          {has('dismissed') ? 'Show message' : 'Dismiss'}
        </button>}
      </span>
    case 'Dialog':
      return <div className="family-preview-stack">
        {trigger(content, { 'aria-haspopup': 'dialog', 'aria-controls': isExpanded ? id : undefined })}
        {interaction && isExpanded && <section id={id} role="dialog" aria-label={label} className="family-preview-panel"
          onKeyDown={event => {
            if (event.key === 'Escape' && behaviours.dismissible) {
              onPreviewState?.('dismissed')
              event.currentTarget.parentElement?.querySelector('button')?.focus()
            }
          }}>
          <strong>{label}</strong><button type="button" {...interaction}>Close</button>
        </section>}
      </div>
    case 'Tooltip':
      return <div className="family-preview-stack">
        {trigger(content, { 'aria-describedby': isExpanded ? id : undefined, 'aria-expanded': undefined })}
        {isExpanded && <span id={id} role={interaction ? 'tooltip' : undefined} className="family-preview-panel">More information about {label}</span>}
      </div>
    case 'File Upload':
      return <div className="family-preview-stack">
        {trigger(content, { onClick: () => fileInput.current?.click() })}
        {interaction && <input ref={fileInput} type="file" multiple={behaviours.multiple} disabled={disabled} hidden
          onChange={event => {
            const names = Array.from(event.currentTarget.files ?? [], file => file.name)
            setFileNames(names.join(', '))
            onPreviewState?.(names.length ? behaviours.async ? 'loading' : 'filled' : 'empty')
          }} />}
        {(fileNames || has('filled') || has('loading') || has('error') || has('success')) && <span role={interaction ? 'status' : undefined}>
          {has('loading') ? 'Uploading…' : has('error') ? 'Upload failed' : has('success') ? 'Upload complete' : fileNames || 'File selected'}
        </span>}
      </div>
    case 'Progress':
      return <span {...surface}><span>{label}</span><progress aria-label={label} max={100}
        value={has('loading') ? undefined : has('complete') ? 100 : has('in progress') || has('failed') ? 50 : 0} /></span>
    case 'Skeleton':
      return <span {...surface} aria-busy={interaction ? !has('ready') : undefined}>
        {has('ready') ? content : <><span className="family-skeleton-line" /><span className="family-skeleton-line" /></>}
      </span>
    case 'Avatar':
      return behaviours.actionable ? trigger(<span className="family-avatar-initials">{label.slice(0, 2).toUpperCase()}</span>)
        : <span {...surface} aria-label={label}><span className="family-avatar-initials">{has('loading') ? '…' : label.slice(0, 2).toUpperCase()}</span></span>
    default:
      return null
  }
}

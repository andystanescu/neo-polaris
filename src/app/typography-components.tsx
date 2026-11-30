import { useEffect, useId, useRef, type ReactNode } from 'react'
import { fontLibrary, fontStack, typeFamily, typographyCssStyle, typographyRoles, type TypographyDesign, type TypographyFamily, type TypographyRole } from '../domain/typography.ts'
import { IconButton } from './icon-button.tsx'
import { NativeSelect } from './form-fields.tsx'
import close from './assets/icon-x.svg'
import more from './assets/header-more.svg'
import check from './assets/icon-check-circle.svg'

export function TypographyFonts({ families, design }: { families: readonly TypographyFamily[]; design?: TypographyDesign }) {
  const definitions = families.filter(family => fontLibrary.some(font => font.name === family.name))
  if (!definitions.length) return null
  const query = definitions.map(({ name, weights, loaded }) => {
    const usedWeights = design ? Object.entries(design.styles).filter(([id]) => typeFamily(design, id)?.name === name)
      .map(([, style]) => style.fontWeight ?? 400) : []
    const inUse = loaded && [...new Set([...loaded, ...usedWeights])].filter(weight => weights.includes(weight))
    return 'family=' + name.replaceAll(' ', '+') + ':wght@' + (inUse?.length ? [...inUse].sort((a, b) => a - b) : weights).join(';')
  }).join('&')
  return <link rel="stylesheet" href={'https://fonts.googleapis.com/css2?' + query + '&display=swap'} />
}

export function RoleChip({ role, roles, label, options = typographyRoles, onChange }: {
  role?: TypographyRole | undefined; roles?: TypographyDesign['settings']['roles']; label?: string
  options?: readonly TypographyRole[]
  onChange?: (role: TypographyRole | undefined) => void
}) {
  return onChange ? <span className="type-role" data-role={role ?? 'None'}>
    <NativeSelect aria-label={label} value={role ?? ''} onChange={event => onChange(event.currentTarget.value as TypographyRole || undefined)}>
      <option value="">No role</option>
      {options.map(value => <option key={value} value={value}>{value}{roles?.[value] && value !== role ? ' · ' + roles[value] : ''}</option>)}
    </NativeSelect>
  </span> : <span className="type-role" data-role={role ?? 'None'}>{role ?? 'No role'}</span>
}

export function FontSpecimen({ family }: { family: TypographyFamily }) {
  return <span className="type-family-specimen" style={{ fontFamily: fontStack(family) }} aria-hidden="true">Aa</span>
}

export function FontCard({ family, selected, roles, disabled, onSelect }: {
  family: TypographyFamily; selected: boolean; roles: readonly TypographyRole[]; disabled: boolean; onSelect: () => void
}) {
  return <button type="button" className="type-font-card" aria-pressed={selected} disabled={disabled} onClick={onSelect}>
    <FontSpecimen family={family} />
    <span className="type-family-text"><strong>{family.name}</strong>
      <small>{family.kind} · {family.weights.length ? family.weights.length + ' weights' : 'Imported'}</small>
      {roles.length > 0 && <span className="type-role-list">{roles.map(role => <RoleChip key={role} role={role} />)}</span>}
    </span>
    {selected && <img className="type-font-selected" src={check} width="20" height="20" alt="" />}
  </button>
}

export function FamilyRow({ family, selected, detail, children, onSelect, onAction, deleteDisabled = false }: {
  family: TypographyFamily; selected?: boolean; detail: string; children?: ReactNode
  onSelect?: () => void; onAction?: (action: 'edit' | 'role' | 'replace' | 'delete') => void
  deleteDisabled?: boolean
}) {
  const actions = useRef<HTMLDetailsElement>(null)
  const content = <><FontSpecimen family={family} /><span className="type-family-text"><strong>{family.name}</strong><small>{detail}</small></span></>
  const items = { edit: 'Edit family…', role: 'Change role', replace: 'Replace with another family…', delete: 'Delete family…' } as const
  return <li className="type-family-row" data-selected={selected}>
    {onSelect ? <button type="button" className="type-family-select" aria-pressed={selected} onClick={onSelect}>{content}</button>
      : <div className="type-family-select">{content}</div>}
    <div className="type-role-list">{children}</div>
    {onAction && <details className="type-family-menu" ref={actions} onKeyDown={event => {
      if (event.key !== 'Escape') return
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary')?.focus()
    }}>
      <summary aria-label={'Actions for ' + family.name}><img src={more} alt="" width="18" height="18" /></summary>
      <div>{(Object.entries(items) as [keyof typeof items, string][]).map(([action, label]) => <button type="button" key={action}
        disabled={action === 'delete' && deleteDisabled}
        title={action === 'delete' && deleteDisabled ? 'Typography needs at least one family.' : undefined}
        onClick={() => { if (actions.current) actions.current.open = false; onAction(action) }}>{label}</button>)}</div>
    </details>}
  </li>
}

export function TypographyDialog({ title, description, wide = false, children, onClose }: {
  title: string; description?: string; wide?: boolean; children: ReactNode; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog className="type-dialog" data-wide={wide} ref={dialog} aria-labelledby={id} onClose={onClose}>
    <header><div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div>
      <IconButton label="Close" onClick={() => dialog.current?.close()}><img src={close} width="20" height="20" alt="" /></IconButton></header>
    {children}
  </dialog>
}

export function TypographySample({ design, id, children }: { design: TypographyDesign; id: string; children: ReactNode }) {
  const style = typographyCssStyle(design, id)
  return style ? <span className="type-sample" style={style}>{children}</span> : null
}

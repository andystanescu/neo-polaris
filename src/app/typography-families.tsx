import { useState } from 'react'
import { fontLibrary, missingTypographyRoles, replaceTypographyFamily, typeCategory, typeFamily, typeStyleName, typographyRoles,
  type FontKind, type TypographyDesign, type TypographyFamily, type TypographyRole } from '../domain/typography.ts'
import { FilterTag } from './filter-tag.tsx'
import { TextInput, SelectInput } from './form-fields.tsx'
import { FamilyRow, FontCard, RoleChip, TypographyDialog, TypographyFonts } from './typography-components.tsx'
import plus from './assets/icon-plus.svg'

type FamilyAction = 'edit' | 'role' | 'replace' | 'delete'
type PanelDialog = { kind: 'choose' } | { kind: FamilyAction; family: TypographyFamily }

function heldRoles(design: TypographyDesign, name: string) {
  return typographyRoles.filter(role => design.settings.roles[role] === name)
}

function usedStyles(design: TypographyDesign, name: string) {
  return Object.keys(design.styles).filter(id => typeFamily(design, id)?.name === name)
}

function assignRole(design: TypographyDesign, family: string, oldRole: TypographyRole | undefined, role: TypographyRole | undefined) {
  const roles = { ...design.settings.roles }
  if (oldRole) delete roles[oldRole]
  if (role) roles[role] = family
  return { ...design, settings: { ...design.settings, roles } }
}

export function TypographyFamilies({ design, selected, onSelect, onChange, onDelete }: {
  design: TypographyDesign; selected: string | undefined; onSelect: (family: string | undefined) => void
  onChange: (design: TypographyDesign) => void; onDelete: (next: TypographyDesign, name: string) => void
}) {
  const [dialog, setDialog] = useState<PanelDialog>()
  const { families, categories, roles } = design.settings
  const dismiss = () => setDialog(undefined)
  function commit(next: TypographyDesign) { onChange(next); dismiss() }
  return <section className="onboarding-panel type-families" aria-labelledby="typography-families">
    <header className="type-panel-heading"><h2 id="typography-families">Families</h2><span className="setup-badge">{families.length} of 4</span></header>
    {families.length ? <ul className="type-family-list">{families.map(family => <FamilyRow key={family.name} family={family}
      selected={selected === family.name} onSelect={() => onSelect(selected === family.name ? undefined : family.name)}
      detail={family.kind + ' · ' + usedStyles(design, family.name).length + ' styles'}
      deleteDisabled={families.length <= 1} onAction={kind => setDialog({ kind, family })}>
      {(heldRoles(design, family.name).length ? heldRoles(design, family.name) : [undefined]).map(role => <RoleChip key={role ?? 'none'}
        role={role} roles={roles} label={(role ?? 'Assign role') + ' for ' + family.name}
        onChange={next => onChange(assignRole(design, family.name, role, next))} />)}
    </FamilyRow>)}</ul> : <p className="type-note">Choose a family to start defining type styles.</p>}
    <div className="type-roles-summary">
      <h3>Roles · what each one styles</h3>
      <dl>{typographyRoles.map(role => <div key={role}><dt><RoleChip role={role} /></dt>
        <dd>{roles[role] ? [roles[role], categories.filter(category => category.role === role).map(category => category.name).join(', ')].filter(Boolean).join(' · ')
          : role === 'Accent' ? 'No family · optional' : 'No family assigned'}</dd></div>)}</dl>
    </div>
    <button className="onboarding-button type-choose" type="button" aria-haspopup="dialog" onClick={() => setDialog({ kind: 'choose' })}>
      <img src={plus} width="16" height="16" alt="" />Choose families</button>
    <p className="type-note">Change a role from its chip. Edit, replace or delete a family from its actions.</p>
    {dialog?.kind === 'choose' && <ChooseFamilies design={design} onClose={dismiss} onCommit={commit} />}
    {dialog && (dialog.kind === 'edit' || dialog.kind === 'role') && <EditFamily design={design} family={dialog.family} onClose={dismiss}
      onCommit={commit} onAction={kind => setDialog({ kind, family: dialog.family })} />}
    {dialog && (dialog.kind === 'replace' || dialog.kind === 'delete') && <ReplaceFamily key={dialog.kind + dialog.family.name}
      design={design} family={dialog.family} replacing={dialog.kind === 'replace'} onClose={dismiss}
      onCommit={next => { onDelete(next, dialog.family.name); dismiss() }} />}
  </section>
}

function ChooseFamilies({ design, onClose, onCommit }: { design: TypographyDesign; onClose: () => void; onCommit: (design: TypographyDesign) => void }) {
  const [draft, setDraft] = useState(design)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FontKind[]>([])
  const { families, roles } = draft.settings
  const availableRoles = typographyRoles.filter(role => !roles[role])
  const library = [...new Map([...fontLibrary, ...design.settings.families].map(family => [family.name, family])).values()]
  const matches = library.filter(family => family.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!filters.length || filters.includes(family.kind)))
  const missing = missingTypographyRoles(draft)
  const missingOverrides = Object.keys(draft.styles).some(id => draft.settings.styleSettings[id]?.family && !typeFamily(draft, id))
  function toggle(family: TypographyFamily) {
    if (families.some(item => item.name === family.name)) {
      setDraft(replaceTypographyFamily(draft, family.name))
      return
    }
    if (families.length >= 4) return
    const next = { ...draft, settings: { ...draft.settings, families: [...families, family] } }
    const role = family.kind === 'Mono' && !roles.Mono ? 'Mono' : (['Primary', ...missing, 'Secondary', 'Mono'] as const).find(role => !roles[role])
    setDraft(role ? assignRole(next, family.name, undefined, role) : next)
  }
  return <TypographyDialog title="Choose families and roles" wide onClose={onClose}
    description="Pick up to four families and give each one a role. Categories follow the family assigned to their role.">
    <TypographyFonts families={fontLibrary.map(family => ({ ...family, loaded: [400] }))} />
    <div className="type-library-layout">
      <div>
        <div className="type-library-filters">
          <TextInput className="type-library-search" label="Search families" type="search" value={query} error={undefined}
            onChange={event => setQuery(event.currentTarget.value)} />
          <div className="type-filter-tags" role="group" aria-label="Filter by font classification">
            <FilterTag label="All" selected={!filters.length} onClick={() => setFilters([])} />
            {(['Sans', 'Serif', 'Mono'] as const).map(kind => <FilterTag key={kind} label={kind} selected={filters.includes(kind)}
              onClick={() => setFilters(previous => previous.includes(kind) ? previous.filter(value => value !== kind) : [...previous, kind])} />)}
          </div>
        </div>
        {matches.length > 0 ? <div className="type-font-grid">{matches.map(family => {
          const selected = families.some(item => item.name === family.name)
          return <FontCard key={family.name} family={family} roles={heldRoles(draft, family.name)}
            selected={selected} disabled={!selected && families.length >= 4} onSelect={() => toggle(family)} />
        })}</div> : <p className="type-note">No families match your filters.</p>}
      </div>
      <aside className="type-roles-summary">
        <header className="type-panel-heading"><h3>Your families</h3><span>{families.length} of 4</span></header>
        <p className="type-note">A family can hold more than one role. Each role has one family.</p>
        <ul className="type-family-list">{families.map(family => <FamilyRow key={family.name} family={family}
          detail={draft.settings.categories.filter(category => roles[category.role] === family.name).map(category => category.name).join(', ') || 'No categories use it'}>
          {heldRoles(draft, family.name).map(role => <RoleChip key={role}
            role={role} roles={roles} label={role + ' for ' + family.name}
            onChange={next => setDraft(assignRole(draft, family.name, role, next))} />)}
          {availableRoles.length > 0 && <RoleChip options={availableRoles} label={'Assign role for ' + family.name}
            onChange={next => setDraft(assignRole(draft, family.name, undefined, next))} />}
          <button type="button" className="type-remove-family" aria-label={'Remove ' + family.name} onClick={() => toggle(family)}>×</button>
        </FamilyRow>)}</ul>
        <p className="type-note" role="status">{missingOverrides ? 'Replace families used by style overrides from the Families panel.'
          : missing.length ? 'Assign a family to ' + missing.join(', ') + '.' : 'Every role in use has a family.'}</p>
      </aside>
    </div>
    <footer className="type-dialog-actions"><button type="button" className="onboarding-button" onClick={onClose}>Cancel</button>
      <button type="button" className="onboarding-button" data-primary="true"
        disabled={!families.length || !!missing.length || missingOverrides} onClick={() => onCommit(draft)}>Use {families.length} {families.length === 1 ? 'family' : 'families'}</button>
    </footer>
  </TypographyDialog>
}

function EditFamily({ design, family, onClose, onCommit, onAction }: {
  design: TypographyDesign; family: TypographyFamily; onClose: () => void; onCommit: (design: TypographyDesign) => void
  onAction: (kind: 'replace' | 'delete') => void
}) {
  const [draft, setDraft] = useState(design)
  const [fallback, setFallback] = useState(family.fallback ?? '')
  const [loaded, setLoaded] = useState(() => new Set(family.loaded ?? family.weights))
  const styles = usedStyles(draft, family.name)
  const usedByWeight = new Map<number, string[]>()
  for (const id of styles) {
    const weight = draft.styles[id]?.fontWeight
    if (weight !== undefined) usedByWeight.set(weight, [...usedByWeight.get(weight) ?? [], id])
  }
  const missing = missingTypographyRoles(draft)
  const available = [...new Set([...family.weights, ...usedByWeight.keys()])].sort((a, b) => a - b)
  return <TypographyDialog title={'Edit ' + family.name} description={family.kind + ' · ' + styles.length + ' styles use it'} onClose={onClose}>
    <div className="type-edit-family">
      <fieldset><legend>Roles</legend><div className="type-filter-tags">{typographyRoles.map(role => {
        const assigned = draft.settings.roles[role] === family.name
        return <FilterTag key={role} label={role} selected={assigned}
          onClick={() => setDraft(assignRole(draft, family.name, assigned ? role : undefined, assigned ? undefined : role))} />
      })}</div>{missing.length > 0 && <p className="type-note">Still needs a family: {missing.join(', ')}.</p>}</fieldset>
      <fieldset><legend>Weights to load</legend><p className="type-note">Weights used by a style stay selected.</p>
        {available.length ? available.map(weight => <label className="type-weight" key={weight}>
          <input type="checkbox" checked={loaded.has(weight) || usedByWeight.has(weight)} disabled={usedByWeight.has(weight)}
            onChange={() => setLoaded(previous => {
              const next = new Set(previous)
              if (next.has(weight)) next.delete(weight)
              else next.add(weight)
              return next
            })} />
          <span>{weight}</span><small>{usedByWeight.get(weight)?.map(id => typeStyleName(draft, id)).join(', ') || 'Not used'}</small>
        </label>) : <p className="type-note">This imported family has no recorded weight inventory.</p>}
      </fieldset>
      <TextInput label="Fallback stack" value={fallback} placeholder="system-ui, sans-serif" error={undefined} onChange={event => setFallback(event.currentTarget.value)} />
      <div className="type-roles-summary type-replace-summary"><div><strong>Replace with another family</strong>
        <p className="type-note">Styles keep their size and spacing. Any weight changes are flagged for review.</p></div>
        <button className="onboarding-button" type="button" onClick={() => onAction('replace')}>Replace…</button></div>
    </div>
    <footer className="type-dialog-actions"><button className="onboarding-button type-danger" type="button"
      disabled={design.settings.families.length <= 1} onClick={() => onAction('delete')}>Delete family…</button>
      <button className="onboarding-button" type="button" onClick={onClose}>Cancel</button>
      <button className="onboarding-button" data-primary="true" type="button" onClick={() => onCommit({
        ...draft, settings: { ...draft.settings, families: draft.settings.families.map(item => item.name === family.name
          ? { ...item, fallback: fallback.trim(), loaded: available.filter(weight => loaded.has(weight) || usedByWeight.has(weight)) } : item) },
      })}>Save changes</button>
    </footer>
  </TypographyDialog>
}

function ReplaceFamily({ design, family, replacing, onClose, onCommit }: {
  design: TypographyDesign; family: TypographyFamily; replacing: boolean; onClose: () => void; onCommit: (design: TypographyDesign) => void
}) {
  const familyRoles = heldRoles(design, family.name)
  const styles = usedStyles(design, family.name)
  const usedWeights = styles.map(id => design.styles[id]?.fontWeight).filter(weight => weight !== undefined)
  const existing = design.settings.families.filter(item => item.name !== family.name)
  const candidates = [...new Map([...fontLibrary, ...existing].filter(item => item.name !== family.name)
    .map(item => [item.name, item])).values()]
  const required = replacing || styles.length > 0 || familyRoles.includes('Primary')
  const [selection, setSelection] = useState(required
    ? existing.find(item => !item.weights.length || usedWeights.every(weight => item.weights.includes(weight)))?.name ??
      existing.find(item => design.settings.roles.Primary === item.name)?.name ?? existing[0]?.name ?? '' : '')
  const replacement = candidates.find(item => item.name === selection)
  const next = replaceTypographyFamily(design, family.name, replacement)
  const swaps = styles.filter(id => design.styles[id]?.fontWeight !== next.styles[id]?.fontWeight)
  return <TypographyDialog title={(replacing ? 'Replace ' : 'Delete ') + family.name + '?'} onClose={onClose}
    description={styles.length ? styles.length + ' styles use ' + family.name + '.' : 'No style uses this family.'}>
    {required && <SelectInput label={familyRoles.length ? 'Who takes ' + familyRoles.join(' and ') + '?' : 'Replacement family'}
      value={selection} onChange={event => setSelection(event.currentTarget.value)}><option value="">Choose a family</option>
      {candidates.map(item => <option key={item.name} value={item.name}>{item.name} · {item.kind}</option>)}</SelectInput>}
    {replacement && <div className="type-roles-summary">
      <h3>What changes</h3><p>{styles.length} styles move to {replacement.name}. Their size and spacing stay the same.</p>
      {swaps.length ? <ul>{swaps.map(id => <li key={id}>{typeCategory(design, id).name} / {typeStyleName(design, id)} · {design.styles[id]?.fontWeight} → {next.styles[id]?.fontWeight}</li>)}</ul>
        : <p>All weights stay the same.</p>}
    </div>}
    <p className="type-note">This change is applied to the working draft.</p>
    <footer className="type-dialog-actions"><button className="onboarding-button" type="button" onClick={onClose}>Cancel</button>
      <button className="onboarding-button type-danger" type="button" disabled={required && !replacement}
        onClick={() => onCommit(next)}>{replacing ? 'Replace ' : 'Delete '}{family.name}</button></footer>
  </TypographyDialog>
}

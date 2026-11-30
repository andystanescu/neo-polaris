import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react'
import { splitColours, type Colours, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { mappedShade, semanticPrefix, tokenCount, type semanticColourGroups } from '../domain/semantic-colour-groups.ts'
import { TextInput } from './form-fields.tsx'
import { IconButton } from './icon-button.tsx'
import { PalettePanelAction } from './palette-panel.tsx'
import { SemanticGroupsPanel } from './semantic-groups-panel.tsx'
import { SemanticTokenDetails } from './semantic-token-details.tsx'
import { TokenMappingRow, tokenPath } from './token-mapping-row.tsx'
import './semantic-tokens.css'

const tokenSheetQuery = '(width < 1024px)'

function subscribeToTokenSheet(change: () => void) {
  const media = window.matchMedia(tokenSheetQuery)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}

function isTokenSheet() {
  return window.matchMedia(tokenSheetQuery).matches
}

function navigateRows(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('.token-mapping-row')]
  const index = rows.findIndex(row => row === event.target)
  if (index < 0) return
  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1
    : event.key === 'ArrowUp' ? Math.max(0, index - 1) : Math.min(rows.length - 1, index + 1)
  rows[next]?.focus()
}

export function SemanticColourEditor({ colours, bindings, saved, savedBindings, data, paletteNames, project, target, onAddGroup, onChange, onDelete }: {
  colours: Colours; bindings: SemanticBindings; saved: Colours; savedBindings: SemanticBindings
  data: ReturnType<typeof semanticColourGroups>; paletteNames: Readonly<Partial<Record<string, string>>>
  project: Project; target: string | undefined
  onAddGroup: (prefix: string, name: string) => void; onChange: (colours: Colours, bindings: SemanticBindings) => void
  onDelete: (tokens: readonly ColourToken[], prefix?: string) => void
}) {
  const { primitiveColours, palettes } = data
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const targetToken = [...data.reviews.keys()].find(token => encodeURIComponent(token) === target)
  const [selection, setSelection] = useState(() => targetToken ? `group:${semanticPrefix(targetToken)}` : undefined)
  const [selectedToken, setSelectedToken] = useState(targetToken)
  const [focusedToken, setFocusedToken] = useState(targetToken)
  const [sheetOpen, setSheetOpen] = useState(Boolean(targetToken))
  const [deletion, setDeletion] = useState<{ name: string; tokens: readonly ColourToken[]; prefix?: string }>()
  const compactEditor = useSyncExternalStore(subscribeToTokenSheet, isTokenSheet)
  const dialog = useRef<HTMLDialogElement>(null)
  const deleteDialog = useRef<HTMLDialogElement>(null)
  const deleteId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const listHeading = useRef<HTMLHeadingElement>(null)
  const focusEditor = useRef(false)
  const group = data.groups.find(group => `group:${group.prefix}` === selection)
    ?? data.groups.find(group => group.prefix === 'text') ?? data.groups[0]
  const isView = selection === 'attention' || selection === 'unused'
  const selected = isView ? selection : group ? `group:${group.prefix}` : ''
  const tokens = selected === 'attention' ? data.needsAttention : selected === 'unused' ? data.unused : group?.tokens ?? []
  const title = selected === 'attention' ? 'Needs attention' : selected === 'unused' ? 'Unused' : group?.name ?? 'Tokens'
  const checksContrast = tokens.some(id => data.reviews.get(id)?.threshold)
  const token = selectedToken && data.reviews.has(selectedToken) ? selectedToken : tokens[0]
  const focused = focusedToken && tokens.includes(focusedToken) ? focusedToken : token && tokens.includes(token) ? token : tokens[0]
  const review = token && data.reviews.get(token)
  const template = token ? bindings[token] : undefined
  const lightShade = template?.light && primitiveColours.has(template.light) ? template.light
    : [...primitiveColours.keys()].find(id => id.endsWith('.500')) ?? primitiveColours.keys().next().value
  const darkShade = template?.dark && primitiveColours.has(template.dark) ? template.dark : lightShade
  const deletingGroup = deletion?.prefix !== undefined
  const usedCount = deletion?.tokens.filter(id => {
    const use = data.reviews.get(id)
    return use?.components?.size || use?.patterns?.size || use?.layouts?.size
  }).length ?? 0

  useEffect(() => {
    if (compactEditor && sheetOpen && dialog.current && !dialog.current.open) dialog.current.showModal()
    if (!compactEditor && sheetOpen) setSheetOpen(false)
  }, [compactEditor, sheetOpen, token])

  useLayoutEffect(() => {
    if (!focusEditor.current) return
    focusEditor.current = false
    heading.current?.focus()
  }, [token])

  useLayoutEffect(() => {
    if (deletion && !deleteDialog.current?.open) deleteDialog.current?.showModal()
  }, [deletion])

  function select(id: string) {
    setSelection(id)
    setSelectedToken(undefined)
    setFocusedToken(undefined)
    setAdding(false)
    setError('')
  }

  function openToken(id: ColourToken, fromKeyboard: boolean) {
    setSelectedToken(id)
    if (compactEditor) setSheetOpen(true)
    else if (fromKeyboard) {
      if (id === token) heading.current?.focus()
      else focusEditor.current = true
    }
  }

  function addToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!lightShade || !darkShade) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim().toLowerCase().replaceAll('/', '.')
    const prefix = group?.prefix
    const id: ColourToken = name.startsWith('colour.') ? name as ColourToken
      : `colour.${prefix && !name.startsWith(`${prefix}.`) ? `${prefix}.` : ''}${name}`
    if (prefix && semanticPrefix(id) !== prefix) {
      setError(`Enter a token name inside ${prefix}/.`)
      return
    }
    if (!/^colour\.[a-z][\w-]*(?:\.[\w-]+)*$/.test(id) || Object.hasOwn(colours, id) || splitColours({ [id]: '#000000' }).palettes.length) {
      setError('Enter a unique semantic token name, such as action.text.')
      return
    }
    onChange({ ...colours, [id]: primitiveColours.get(lightShade) }, { ...bindings, [id]: { light: lightShade, dark: darkShade } })
    select(`group:${semanticPrefix(id)}`)
    openToken(id, true)
  }

  function confirmDelete() {
    if (!deletion) return
    deleteDialog.current?.close()
    dialog.current?.close()
    setSheetOpen(false)
    if (deletingGroup) select('')
    else {
      const index = tokens.indexOf(deletion.tokens[0]!)
      const next = tokens[index + 1] ?? tokens[index - 1]
      setSelectedToken(next)
      setFocusedToken(next)
    }
    onDelete(deletion.tokens, deletion.prefix)
    listHeading.current?.focus()
  }

  const first = group?.tokens[0]
  const details = token && review && <SemanticTokenDetails key={token} token={token} colours={colours} bindings={bindings}
    saved={saved} savedBindings={savedBindings} modes={data} palettes={palettes} paletteNames={paletteNames}
    backgrounds={data.backgrounds} fallback={first ? bindings[first] : undefined}
    review={review} project={project} headingRef={heading} onChange={onChange} deleteDialogId={deleteId}
    onDelete={() => setDeletion({ name: tokenPath(token), tokens: [token] })}
    {...(compactEditor ? { onClose: () => dialog.current?.close() } : {})} />

  return <div className="colours-layout semantic-colours-layout">
    <SemanticGroupsPanel data={data} total={data.reviews.size} selected={selected} onSelect={select} onAdd={(prefix, name) => {
      onAddGroup(prefix, name)
      select('group:' + prefix)
    }} />
    <section className="onboarding-panel semantic-tokens-panel" aria-labelledby="semantic-tokens-heading">
      <header className="semantic-tokens-header">
        <div>
          <h2 id="semantic-tokens-heading" ref={listHeading} tabIndex={-1}>{title}</h2>
          {!isView && group?.prefix && <p className="semantic-groups-help">
            {group.prefix}/ · {tokenCount(tokens.length)}{checksContrast && ' · checked on bg/surface unless noted'}
          </p>}
        </div>
        {!isView && <div className="semantic-token-actions">
          <PalettePanelAction label="Add token" expanded={adding} disabled={!lightShade} onClick={() => {
            setAdding(!adding)
            setError('')
          }} />
          {group && <IconButton label="Delete group" variant="destructive" aria-haspopup="dialog" aria-controls={deleteId}
            onClick={() => setDeletion({ name: group.name, tokens: group.tokens, prefix: group.prefix })}>
            <span className="palette-action-icon palette-delete-icon" aria-hidden="true" />
          </IconButton>}
        </div>}
      </header>
      {!isView && !lightShade && <p className="shade-note">Add a primitive palette before creating a semantic token.</p>}
      {adding && lightShade && <form className="palette-form" onSubmit={addToken}>
        <TextInput label="Token name" name="name" required autoFocus error={error || undefined}
          {...(group?.prefix ? { helper: 'Added under ' + group.prefix + '/.' } : {})} />
        <button className="onboarding-button" data-primary="true" type="submit">Create token</button>
      </form>}
      {tokens.length ? <>
        <div className="token-mapping-grid" role="grid" aria-labelledby="semantic-tokens-heading" onKeyDown={navigateRows}>
          <div role="row" className="token-mapping-columns">
            {['Token', 'Light', 'Dark', 'Contrast', 'Used'].map(label => <div key={label} role="columnheader">{label}</div>)}
          </div>
          {tokens.map(id => {
            const mapping = bindings[id]
            const light = mappedShade(mapping, 'light')
            const dark = mappedShade(mapping, 'dark')
            return <TokenMappingRow key={id} token={id} review={data.reviews.get(id)!} paletteNames={paletteNames}
              light={{ shade: light, colour: data.light[id] }}
              dark={{ shade: dark, colour: data.dark[id] }}
              selected={id === token} focused={id === focused} onFocus={() => setFocusedToken(id)}
              onOpen={fromKeyboard => openToken(id, fromKeyboard)} />
          })}
        </div>
        {!isView && checksContrast && <p className="semantic-groups-help">
          On-brand uses bg/brand, on-danger uses bg/danger, nav tokens use bg/nav, inverse uses bg/inverse, and brand-pressed uses bg/brand-subtle.
          Disabled tokens are exempt from contrast checks.
        </p>}
      </> : <p className="shade-note">{selected === 'attention' ? 'No tokens need attention.' : selected === 'unused' ? 'No unused tokens.'
        : group ? 'No tokens in this group yet.' : 'No semantic tokens yet.'}</p>}
    </section>
    {details && compactEditor ? <dialog className="semantic-token-sheet" ref={dialog} aria-labelledby="semantic-token-editor-heading"
      onClose={() => setSheetOpen(false)}>{details}</dialog>
      : <section className="onboarding-panel semantic-token-details" aria-labelledby="semantic-token-editor-heading">
        {details || <>
          <h2 id="semantic-token-editor-heading">Token editor</h2>
          <p className="shade-note">Tokens in this view can be opened to edit their light and dark mappings.</p>
        </>}
      </section>}
    <dialog className="palette-delete-dialog" ref={deleteDialog} id={deleteId}
      aria-labelledby={deleteId + '-title'} aria-describedby={deleteId + '-description'} onClose={() => setDeletion(undefined)}>
      <h2 id={deleteId + '-title'}>Delete {deletion?.name}?</h2>
      <div id={deleteId + '-description'}>
        <p>{deletingGroup ? deletion?.tokens.length ? `This removes the group and its ${tokenCount(deletion.tokens.length)} from the draft.`
          : 'This removes the empty group from the draft.' : 'This removes the token and its Light and Dark mappings from the draft.'}</p>
        {usedCount > 0 && <p>{tokenCount(usedCount)} in this selection {usedCount === 1 ? 'is' : 'are'} used by components, patterns or layouts.
          Reassign those references to avoid missing values after saving.</p>}
      </div>
      <div className="palette-delete-actions">
        <button className="onboarding-button" type="button" autoFocus onClick={() => deleteDialog.current?.close()}>Cancel</button>
        <button className="onboarding-button palette-confirm-delete" type="button" onClick={confirmDelete}>
          {deletingGroup ? 'Delete group' : 'Delete token'}
        </button>
      </div>
    </dialog>
  </div>
}

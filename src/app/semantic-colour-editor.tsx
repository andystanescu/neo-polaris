import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react'
import { normaliseHex, splitColours, type Colours, type Palette, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { semanticColourGroups, semanticPrefix, tokenCount, type SemanticGroupNames } from '../domain/semantic-colour-groups.ts'
import { TextInput } from './form-fields.tsx'
import { PalettePanelAction } from './palette-panel.tsx'
import { SemanticGroupsPanel } from './semantic-groups-panel.tsx'
import { SemanticTokenDetails } from './semantic-token-details.tsx'
import { TokenMappingRow } from './token-mapping-row.tsx'
import './semantic-tokens.css'

function primitiveOptions(palettes: Palette[]) {
  return new Map(palettes.flatMap(palette => Object.entries(palette.shades).map(([shade, colour]) =>
    [`colour.${palette.id}.${shade}` as ColourToken, colour] as const)))
}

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

export function SemanticColourEditor({ colours, bindings, names, project, target, onAddGroup, onChange }: {
  colours: Colours; bindings: SemanticBindings; names: SemanticGroupNames; project: Project; target: string | undefined
  onAddGroup: (prefix: string, name: string) => void; onChange: (colours: Colours, bindings: SemanticBindings) => void
}) {
  const { semantic, palettes } = splitColours(colours)
  const thematic = new Map(semantic)
  for (const [key, mapping] of Object.entries(bindings)) {
    const token = key as ColourToken
    const value = colours[token]
    if (mapping?.darkDirect && value) thematic.set(token, value)
  }
  const options = primitiveOptions(palettes)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const targetToken = [...thematic.keys()].find(token => encodeURIComponent(token) === target)
  const [selection, setSelection] = useState(() => targetToken ? `group:${semanticPrefix(targetToken)}` : undefined)
  const [selectedToken, setSelectedToken] = useState(targetToken)
  const [focusedToken, setFocusedToken] = useState(targetToken)
  const [sheetOpen, setSheetOpen] = useState(false)
  const compactEditor = useSyncExternalStore(subscribeToTokenSheet, isTokenSheet)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const focusEditor = useRef(false)
  const data = semanticColourGroups(thematic, colours, bindings, names, project)
  const group = data.groups.find(group => `group:${group.prefix}` === selection)
    ?? data.groups.find(group => group.prefix === 'text') ?? data.groups[0]
  const isView = selection === 'attention' || selection === 'unused'
  const selected = isView ? selection : group ? `group:${group.prefix}` : ''
  const tokens = selected === 'attention' ? data.needsAttention : selected === 'unused' ? data.unused : group?.tokens ?? []
  const title = selected === 'attention' ? 'Needs attention' : selected === 'unused' ? 'Unused' : group?.name ?? 'Tokens'
  const checksContrast = tokens.some(id => data.reviews.get(id)?.threshold)
  const token = selectedToken && tokens.includes(selectedToken) ? selectedToken : tokens[0]
  const focused = focusedToken && tokens.includes(focusedToken) ? focusedToken : token
  const review = token && data.reviews.get(token)
  const template = token ? bindings[token] : undefined
  const lightShade = template?.light && options.has(template.light) ? template.light
    : token ? undefined : [...options.keys()].find(id => id.endsWith('.500')) ?? options.keys().next().value
  const darkShade = template?.dark && options.has(template.dark) ? template.dark : undefined

  useEffect(() => {
    if (compactEditor && sheetOpen && dialog.current && !dialog.current.open) dialog.current.showModal()
    if (!compactEditor && sheetOpen) setSheetOpen(false)
  }, [compactEditor, sheetOpen, token])

  useLayoutEffect(() => {
    if (!focusEditor.current) return
    focusEditor.current = false
    heading.current?.focus()
  }, [token])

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
    const direct = String(form.get('value') ?? (token && data.light[token]) ?? '#000000')
    const value = (lightShade && options.get(lightShade)) ?? direct
    const mapping = { direct, ...(lightShade && { light: lightShade }), ...(darkShade && { dark: darkShade }),
      ...(!darkShade && template?.darkDirect && { darkDirect: template.darkDirect }) }
    onChange({ ...colours, [id]: value }, { ...bindings, [id]: mapping })
    select(`group:${semanticPrefix(id)}`)
    openToken(id, true)
  }

  const details = token && review && <SemanticTokenDetails token={token} colours={colours} bindings={bindings}
    modes={data} options={options} review={review} project={project} headingRef={heading} onChange={onChange}
    {...(compactEditor ? { onClose: () => dialog.current?.close() } : {})} />

  return <div className="colours-layout semantic-colours-layout">
    <SemanticGroupsPanel data={data} total={thematic.size} selected={selected} onSelect={select} onAdd={(prefix, name) => {
      onAddGroup(prefix, name)
      select('group:' + prefix)
    }} />
    <section className="onboarding-panel semantic-tokens-panel" aria-labelledby="semantic-tokens-heading">
      <header className="semantic-tokens-header">
        <div>
          <h2 id="semantic-tokens-heading">{title}</h2>
          {!isView && group?.prefix && <p className="semantic-groups-help">
            {group.prefix}/ · {tokenCount(tokens.length)}{checksContrast && ' · checked on bg/surface unless noted'}
          </p>}
        </div>
        {!isView && <PalettePanelAction label="Add token" expanded={adding} onClick={() => {
          setAdding(!adding)
          setError('')
        }} />}
      </header>
      {adding && <form className="palette-form" onSubmit={addToken}>
        <TextInput label="Token name" name="name" required autoFocus error={error || undefined}
          {...(group?.prefix ? { helper: 'Added under ' + group.prefix + '/.' } : {})} />
        {!lightShade && <TextInput label="Colour" name="value" type="color" error={undefined}
          defaultValue={normaliseHex((token && data.light[token]) || '') ?? '#000000'} />}
        <button className="onboarding-button" data-primary="true" type="submit">Create token</button>
      </form>}
      {tokens.length ? <>
        <div className="token-mapping-grid" role="grid" aria-labelledby="semantic-tokens-heading" onKeyDown={navigateRows}>
          <div role="row" className="token-mapping-columns">
            {['Token', 'Light', 'Dark', 'Contrast', 'Used'].map(label => <div key={label} role="columnheader">{label}</div>)}
          </div>
          {tokens.map(id => {
            const mapping = bindings[id]
            const light = mapping?.light
            const dark = mapping?.dark ?? (mapping?.darkDirect ? undefined : light)
            return <TokenMappingRow key={id} token={id} review={data.reviews.get(id)!}
              light={{ shade: light, colour: light ? colours[light] : data.light[id] }}
              dark={{ shade: dark, colour: dark ? colours[dark] : data.dark[id] }}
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
  </div>
}

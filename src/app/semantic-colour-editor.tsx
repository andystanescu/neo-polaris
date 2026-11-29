import { useState } from 'react'
import { resolveSemanticColours, splitColours, type Colours, type Palette, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import type { Project } from '../domain/project.ts'
import { semanticColourGroups, semanticPrefix, tokenCount, type SemanticGroupNames } from '../domain/semantic-colour-groups.ts'
import { SelectInput, TextInput } from './form-fields.tsx'
import { SemanticGroupsPanel } from './semantic-groups-panel.tsx'

function primitiveOptions(palettes: Palette[]) {
  return palettes.flatMap(palette => Object.entries(palette.shades).map(([shade, colour]) => ({
    id: `colour.${palette.id}.${shade}` as ColourToken, colour,
  })))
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
  const darkColours = resolveSemanticColours(colours, bindings, 'dark')
  const options = primitiveOptions(palettes)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [selection, setSelection] = useState(() => {
    const token = [...thematic.keys()].find(token => encodeURIComponent(token) === target)
    return token ? `group:${semanticPrefix(token)}` : undefined
  })
  const data = semanticColourGroups(thematic, colours, bindings, names, project)
  const group = data.groups.find(group => `group:${group.prefix}` === selection)
    ?? data.groups.find(group => group.prefix === 'text') ?? data.groups[0]
  const isView = selection === 'attention' || selection === 'unused'
  const selected = isView ? selection : group ? `group:${group.prefix}` : ''
  const tokens = selected === 'attention' ? data.needsAttention : selected === 'unused' ? data.unused : group?.tokens ?? []
  const title = selected === 'attention' ? 'Needs attention' : selected === 'unused' ? 'Unused' : group?.name ?? 'Semantic colours'

  function select(id: string) {
    setSelection(id)
    setAdding(false)
    setError('')
  }

  return <div className="colours-layout semantic-colours-layout">
    <SemanticGroupsPanel data={data} total={thematic.size} selected={selected} onSelect={select} onAdd={(prefix, name) => {
      onAddGroup(prefix, name)
      select(`group:${prefix}`)
    }} />
    <section className="onboarding-panel reuse-editor">
      <header>
        <h2>{title}</h2>
        {!isView && group?.prefix && <p className="semantic-groups-help">{group.prefix}/ · {tokenCount(tokens.length)}</p>}
      </header>
      {tokens.length ? <dl className="workspace-tokens">{tokens.map(token => {
        const value = thematic.get(token)!
        const mapping = bindings[token]
        return <div key={token} data-search-target={encodeURIComponent(token)} tabIndex={-1}>
          <dt>{token}</dt><dd className="reuse-form">
            <label className="editor-field">Direct colour<input aria-label={token + ' direct colour'} type="color"
              disabled={Boolean(mapping?.light && colours[mapping.light])}
              value={/^#[\da-f]{6}$/i.test(value) ? value : '#000000'}
              onChange={event => {
                const direct = event.currentTarget.value
                onChange({ ...colours, [token]: direct }, { ...bindings, [token]: { ...mapping, direct } })
              }} /></label>
            <code>Light {value}</code>
            <code>Dark {darkColours[token]}</code>
            {mapping?.darkDirect && !mapping.dark && <label className="editor-field">Direct dark colour
              <input aria-label={token + ' direct dark colour'} type="color"
                value={/^#[\da-f]{6}$/i.test(mapping.darkDirect) ? mapping.darkDirect : '#000000'}
                onChange={event => onChange(colours, { ...bindings, [token]: { ...mapping, darkDirect: event.currentTarget.value } })} />
            </label>}
            {(['light', 'dark'] as const).map(mode => <SelectInput label={mode === 'light' ? 'Light mapping' : 'Dark mapping'}
              key={mode} aria-label={token + ' ' + mode + ' mapping'}
              value={mapping?.[mode] ?? (mode === 'dark' && mapping?.darkDirect ? 'direct' : '')}
              onChange={event => {
                const choice = options.find(option => option.id === event.currentTarget.value)
                const next = { ...mapping }
                if (choice) {
                  if (mode === 'light' && !mapping?.light) next.direct = value
                  next[mode] = choice.id
                }
                else {
                  delete next[mode]
                  if (mode === 'dark' && !event.currentTarget.value) delete next.darkDirect
                }
                onChange(colours, { ...bindings, [token]: next })
              }}>
              <option value="">{mode === 'light' ? 'Use direct colour' : 'Use light colour'}</option>
              {mode === 'dark' && mapping?.darkDirect && <option value="direct">Use direct dark colour</option>}
              {mapping?.[mode] && !options.some(option => option.id === mapping[mode]) &&
                <option value={mapping[mode]}>{mapping[mode]} (missing)</option>}
              {options.map(option => <option key={option.id} value={option.id}>{option.id} · {option.colour}</option>)}
            </SelectInput>)}
          </dd>
        </div>
      })}</dl> : <p>{selected === 'attention' ? 'No tokens need attention.' : selected === 'unused' ? 'No unused tokens.'
        : group ? 'No tokens in this group yet.' : 'No semantic colours yet.'}</p>}
      {!isView && (adding ? <form className="reuse-form" key={selected} onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const name = String(data.get('name') ?? '').trim().toLowerCase().replaceAll('/', '.')
        const prefix = group?.prefix
        const token: ColourToken = name.startsWith('colour.') ? name as ColourToken
          : `colour.${prefix && !name.startsWith(`${prefix}.`) ? `${prefix}.` : ''}${name}`
        if (prefix && semanticPrefix(token) !== prefix) {
          setError(`Enter a token name inside ${prefix}/.`)
          return
        }
        if (!/^colour\.[a-z][\w-]*(?:\.[\w-]+)*$/.test(token) || Object.hasOwn(colours, token) || splitColours({ [token]: '#000000' }).palettes.length) {
          setError('Enter a unique semantic token name, such as action.text.')
          return
        }
        onChange({ ...colours, [token]: String(data.get('value')) }, bindings)
        setAdding(false)
        setError('')
      }}>
        <TextInput label="Token name" name="name" required error={error || undefined}
          {...(group?.prefix ? { helper: `Added under ${group.prefix}/.` } : {})} />
        <TextInput label="Colour" name="value" type="color" error={undefined} />
        <button className="onboarding-button" type="button" onClick={() => { setAdding(false); setError('') }}>Cancel</button>
        <button className="onboarding-button" data-primary="true" type="submit">Add colour</button>
      </form> : <button className="onboarding-button" type="button" onClick={() => setAdding(true)}>Add semantic colour</button>)}
    </section>
  </div>
}

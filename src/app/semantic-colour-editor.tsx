import { useState } from 'react'
import { resolveSemanticColours, splitColours, type Colours, type Palette, type SemanticBindings } from '../domain/colours.ts'
import type { ColourToken } from '../domain/foundations.ts'
import { SelectInput, TextInput } from './form-fields.tsx'

function primitiveOptions(palettes: Palette[]) {
  return palettes.flatMap(palette => Object.entries(palette.shades).map(([shade, colour]) => ({
    id: `colour.${palette.id}.${shade}` as ColourToken, colour,
  })))
}

export function SemanticColourEditor({ colours, bindings, onChange }: {
  colours: Colours; bindings: SemanticBindings; onChange: (colours: Colours, bindings: SemanticBindings) => void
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
  return <section className="onboarding-panel reuse-editor">
    <h2>Semantic colours</h2>
    {thematic.size ? <dl className="workspace-tokens">{[...thematic].map(([token, value]) => {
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
    })}</dl> : <p>No semantic colours yet.</p>}
    {adding ? <form className="reuse-form" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const name = String(data.get('name') ?? '').trim().toLowerCase()
      const token: ColourToken = name.startsWith('colour.') ? name as ColourToken : `colour.${name}`
      if (!/^[a-z][\w.-]*$/.test(name) || Object.hasOwn(colours, token) || splitColours({ [token]: '#000000' }).palettes.length) {
        setError('Enter a unique semantic token name, such as action.text.')
        return
      }
      onChange({ ...colours, [token]: String(data.get('value')) }, bindings)
      setAdding(false)
      setError('')
    }}>
      <TextInput label="Token name" name="name" required error={error || undefined} />
      <TextInput label="Colour" name="value" type="color" error={undefined} />
      <button className="onboarding-button" type="button" onClick={() => { setAdding(false); setError('') }}>Cancel</button>
      <button className="onboarding-button" data-primary="true" type="submit">Add colour</button>
    </form> : <button className="onboarding-button" type="button" onClick={() => setAdding(true)}>Add semantic colour</button>}
  </section>
}

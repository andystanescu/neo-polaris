import { useState, type FormEvent } from 'react'
import { foundationTokenLabel, foundationTokenPrefixes } from '../domain/catalogue.ts'
import { addDimensionStep, dimensionGroups, dimensionKinds, dimensionLabels, dimensionOrderIssue, dimensionTokenGroup, dimensionUsage, dimensionValue, rawDimensions,
  type DimensionKind, type DimensionSettings, type DimensionStep } from '../domain/dimensions.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { DimensionPanel, DimensionPreview, DimensionRows } from './dimension-controls.tsx'
import { NumberInput, SelectInput, TextInput } from './form-fields.tsx'
import { PalettePanelAction } from './palette-panel.tsx'
import { Switch } from './switch.tsx'
import type { Project } from '../domain/project.ts'

type EditorProps = { settings: DimensionSettings; project: Project; onChange: (settings: DimensionSettings) => void }
const px = (value: number) => `${value}px`

function StepForm({ base, initialValue, onAdd }: {
  base: number; initialValue?: number | undefined; onAdd: (name: string, value: number) => string | undefined
}) {
  const [error, setError] = useState('')
  return <form className="dimension-form" onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError(onAdd(String(data.get('name')).trim(), Number(data.get('value'))) ?? '')
  }}>
    <TextInput name="name" label="Step name" required autoFocus defaultValue={initialValue === undefined ? '' : px(initialValue)} error={error || undefined} />
    <NumberInput name="value" label="Value" unit="px" min={0} max={100000} step="any" required error={undefined} defaultValue={initialValue ?? base} />
    <button className="onboarding-button" type="submit" data-primary="true">Create step</button>
  </form>
}

function OffScale({ values, onAdd }: { values: ReturnType<typeof rawDimensions>; onAdd: (value: number) => void }) {
  return <div className="dimension-off-scale">
    <header><h3>Off-scale values</h3><span className="setup-badge">{values.length} found</span></header>
    <p className="dimension-note">Raw values in component styles that have no corresponding scale step.</p>
    {values.length ? <ul>{values.map(({ value, users }) => <li key={value}>
      <strong>{px(value)}</strong><span className="setup-badge">{users.length} {users.length === 1 ? 'component' : 'components'}</span>
      <p className="dimension-note">{users.join(', ')}</p>
      <button className="onboarding-button" type="button" onClick={() => onAdd(value)}>Add as step</button>
    </li>)}</ul> : <p className="dimension-note">No off-scale values found.</p>}
  </div>
}

export function dimensionStepError(settings: DimensionSettings, step: DimensionStep) {
  return !step.name.trim() ? 'Enter a step name.'
    : settings.steps.some(entry => entry.id !== step.id && entry.name.toLowerCase() === step.name.toLowerCase()) ? 'Step names must be unique.' : undefined
}

function nextStep(settings: DimensionSettings, name: string, value: number) {
  if (!name || settings.steps.some(step => step.name.toLowerCase() === name.toLowerCase())) return 'Enter a unique step name.'
  if (!Number.isFinite(value) || value < 0 || settings.steps.some(step => dimensionValue(step, settings.base) === value)) return 'Enter a value that is not already on the scale.'
  return addDimensionStep(settings, name, value)
}

export function DimensionScale({ settings, project, onChange, target }: EditorProps & { target: string | undefined }) {
  const [selection, setSelection] = useState(() => settings.steps.find(step => encodeURIComponent(step.id) === target)?.id ?? 'md')
  const [adding, setAdding] = useState<{ value?: number }>()
  const { base, steps } = settings
  const selected = steps.find(entry => entry.id === selection) ?? steps[0]
  const references = (step: string) => dimensionKinds.flatMap(kind => Object.keys(settings.mappings[kind])
    .filter(token => settings.mappings[kind][token] === step).map(token => ({ kind, token, users: dimensionUsage(project, kind, token) })))
  const values = steps.map(step => dimensionValue(step, base))
  const generatedMax = Math.max(0, ...steps.filter(step => step.lockedValue === undefined).map(step => dimensionValue(step, base)))
  const max = generatedMax || Math.max(...values, 0)
  const raw = new Map<number, Set<string>>()
  for (const kind of dimensionKinds) for (const { value, users } of rawDimensions(project, kind)) {
    if (!values.includes(value)) raw.set(value, new Set([...(raw.get(value) ?? []), ...users]))
  }
  const offScale = [...raw].map(([value, users]) => ({ value, users: [...users] })).sort((a, b) => b.users.length - a.users.length)
  const orderIssue = dimensionOrderIssue(settings)
  const used = selected ? references(selected.id) : []
  const users = [...new Set(used.flatMap(item => item.users))].sort()
  const editStep = (next: DimensionStep) => onChange({ ...settings, steps: steps.map(step => step.id === next.id ? next : step) })

  return <div className="dimensions-layout">
    <DimensionPanel title="Scale" count={`${steps.length} steps`}>
      <NumberInput label="Base unit" unit="px" min={0.01} max={1000} step="any" error={undefined} value={base}
        onChange={event => { const value = event.currentTarget.valueAsNumber; if (value > 0 && value <= 1000) onChange({ ...settings, base: value }) }} />
      <div><h3>Method</h3><p>Multiples of base</p></div>
      <div><h3>Multipliers</h3><p className="dimension-note">{steps.filter(step => step.lockedValue === undefined).map(step => `×${Number(step.factor.toFixed(4))}`).join(' · ')}</p></div>
      <ul className="dimension-checks"><ComplianceRow size="compact" check={orderIssue ? `${steps[orderIssue]?.name} must be greater than ${steps[orderIssue - 1]?.name}` : 'Scale increases in order'}
        result={orderIssue ? 'fail' : 'pass'} /></ul>
      <OffScale values={offScale} onAdd={value => setAdding({ value })} />
    </DimensionPanel>
    <DimensionPanel title="Steps" count={steps.length}>
      <DimensionRows selected={selected?.id} max={max} onSelect={setSelection} rows={steps.map(step => ({
        id: step.id, label: 'scale/' + step.name, value: dimensionValue(step, base), detail: `×${Number(step.factor.toFixed(4))}`,
        used: new Set(references(step.id).flatMap(entry => entry.users)).size, locked: step.lockedValue !== undefined,
      }))} />
      <PalettePanelAction label="Add step" expanded={!!adding} onClick={() => setAdding(adding ? undefined : {})} />
      {adding && <StepForm key={adding.value ?? 'new'} base={base} initialValue={adding.value} onAdd={(name, value) => {
        const result = nextStep(settings, name, value)
        if (typeof result === 'string') return result
        onChange(result)
        setSelection(result.steps.find(step => step.name === name)!.id)
        setAdding(undefined)
      }} />}
    </DimensionPanel>
    <DimensionPanel title={selected ? `scale/${selected.name || 'step'}` : 'Step editor'} className="dimension-inspector">
      {selected ? <>
        <p className="dimension-note">{px(dimensionValue(selected, base))} · {users.length} in use</p>
        <TextInput label="Step name" error={dimensionStepError(settings, selected)} value={selected.name} disabled={selected.lockedValue !== undefined}
          onChange={event => editStep({ ...selected, name: event.currentTarget.value })} />
        <NumberInput label="Multiplier" unit={'× ' + px(base)} min={0} max={100000} step="any" error={undefined} value={Number(selected.factor.toFixed(6))}
          disabled={selected.lockedValue !== undefined} onChange={event => {
            const factor = event.currentTarget.valueAsNumber
            if (Number.isFinite(factor) && factor >= 0 && factor <= 100000) editStep({ ...selected, factor })
          }} />
        <NumberInput label="Value" unit="px" min={0} max={100000} step="any" error={undefined} value={dimensionValue(selected, base)}
          disabled={selected.lockedValue === undefined} onChange={event => {
            const lockedValue = event.currentTarget.valueAsNumber
            if (Number.isFinite(lockedValue) && lockedValue >= 0 && lockedValue <= 100000) editStep({ ...selected, lockedValue })
          }} />
        <Switch label="Lock step" checked={selected.lockedValue !== undefined} onChange={locked => {
          const { lockedValue, ...step } = selected
          editStep(locked ? { ...step, lockedValue: dimensionValue(selected, base) } : { ...step, factor: (lockedValue ?? 0) / base })
        }} />
        <p className="dimension-note">A locked step keeps its value when the base changes.</p>
        <div><h3>Preview</h3><DimensionPreview kind="spacing" value={dimensionValue(selected, base)} /></div>
        <div><h3>Mapped tokens</h3>{used.length ? <ul className="dimension-references">{used.map(({ kind, token }) => <li key={kind + token}>
          <a href={`#foundations/dimensions/${dimensionLabels[kind].toLowerCase()}/${encodeURIComponent(token)}`}>{foundationTokenLabel(kind, token)}</a>
        </li>)}</ul> : <p className="dimension-note">No tokens use this step yet.</p>}</div>
        <div><h3>Used by</h3><p className="dimension-note">{users.join(', ') || 'No components, patterns or layouts use this step.'}</p></div>
      </> : <p>Select a step to inspect it.</p>}
    </DimensionPanel>
  </div>
}

export function DimensionMappings({ settings, project, onChange, kind, target }: EditorProps & {
  kind: DimensionKind; target: string | undefined
}) {
  const initial = Object.keys(settings.mappings[kind]).find(token => encodeURIComponent(token) === target)
  const groups = dimensionGroups(settings, kind)
  const [groupId, setGroup] = useState(() => groups.find(group => initial && group.tokens.includes(initial))?.id)
  const [tokenId, setToken] = useState(initial)
  const [adding, setAdding] = useState<'group' | 'token' | 'step'>()
  const [rawStep, setRawStep] = useState<number>()
  const [error, setError] = useState('')
  const group = groups.find(item => item.id === groupId) ?? groups[0]
  const tokens = group?.tokens ?? []
  const token = tokenId && tokens.includes(tokenId) ? tokenId : tokens[0]
  const selectedStep = settings.steps.find(step => token && settings.mappings[kind][token] === step.id)
  const value = selectedStep ? dimensionValue(selectedStep, settings.base) : undefined
  const label = dimensionLabels[kind]
  const max = Math.max(0, ...tokens.map(id => {
    const step = settings.steps.find(entry => settings.mappings[kind][id] === entry.id)
    return step ? dimensionValue(step, settings.base) : 0
  }))
  const raw = rawDimensions(project, kind)
  const offScale = raw.filter(item => !settings.steps.some(step => dimensionValue(step, settings.base) === item.value))
  const users = token ? dimensionUsage(project, kind, token) : []
  const candidates = raw.find(item => item.value === value)?.users ?? []
  const groupOrder = tokens.map(id => settings.steps.findIndex(step => step.id === settings.mappings[kind][id]))
  const outOfOrder = groupOrder.some((position, index) => index > 0 && position < groupOrder[index - 1]!)
  const sizeTargets = kind === 'sizes' && (group?.id === 'controls' || group?.id === 'control') ? tokens : []

  function changeMapping(id: string, step: string) {
    onChange({ ...settings, mappings: { ...settings.mappings, [kind]: { ...settings.mappings[kind], [id]: step } } })
  }
  function toggleForm(form: typeof adding) {
    setAdding(adding === form ? undefined : form)
    setError('')
  }
  function addGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim().toLowerCase().replace(/\s+/g, '-')
    if (!/^[a-z][\w-]*$/.test(name) || groups.some(group => group.id === name)) {
      setError('Enter a unique group name.')
      return
    }
    onChange({ ...settings, groups: { ...settings.groups, [kind]: [...(settings.groups?.[kind] ?? []), name] } })
    setGroup(name)
    setAdding(undefined)
  }
  function addToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const prefix = foundationTokenPrefixes[kind]
    const path = foundationTokenLabel(kind, String(data.get('name')).trim()).toLowerCase().replaceAll('/', '.')
    const id = `${prefix}.${group?.id && !path.includes('.') ? group.id + '.' : ''}${path}`
    const step = String(data.get('step'))
    if (!/^[\w-]+(?:\.[\w-]+)*$/.test(path) || Object.hasOwn(settings.mappings[kind], id) || !settings.steps.some(entry => entry.id === step)) {
      setError('Enter a unique token name and choose a scale step.')
      return
    }
    changeMapping(id, step)
    setGroup(dimensionTokenGroup(kind, id))
    setToken(id)
    setAdding(undefined)
  }

  return <div className="dimensions-layout">
    <DimensionPanel title={kind === 'spacing' ? 'Token groups' : label + ' groups'} count={groups.length}>
      {groups.length > 0 ? <ul className="dimension-groups">{groups.map(item => <li key={item.id}>
        <button type="button" aria-pressed={group?.id === item.id} onClick={() => { setGroup(item.id); setToken(undefined); setAdding(undefined) }}>
          <strong>{item.name}</strong><span className="dimension-note">{item.tokens.length} tokens</span>
        </button>
      </li>)}</ul> : <p className="dimension-note">Add a group or create a token.</p>}
      <PalettePanelAction label="Add group" expanded={adding === 'group'} onClick={() => toggleForm('group')} />
      {adding === 'group' && <form className="dimension-form" onSubmit={addGroup}>
        <TextInput label="Group name" name="name" required autoFocus error={error || undefined} />
        <button type="submit" className="onboarding-button" data-primary="true">Create group</button>
      </form>}
      <OffScale values={offScale} onAdd={value => { setRawStep(value); setAdding('step') }} />
      {adding === 'step' && <StepForm key={rawStep} base={settings.base} initialValue={rawStep} onAdd={(name, value) => {
        const result = nextStep(settings, name, value)
        if (typeof result === 'string') return result
        onChange(result)
        setAdding(undefined)
      }} />}
      {adding === 'step' && <button type="button" className="onboarding-button" onClick={() => setAdding(undefined)}>Cancel</button>}
    </DimensionPanel>
    <DimensionPanel title={group?.name ?? label + ' tokens'} count={`${tokens.length} tokens`}>
      <p className="dimension-note">Each token points to a step on the shared scale.</p>
      {tokens.length > 0 ? <DimensionRows selected={token} kind={kind} max={max} onSelect={setToken} rows={tokens.flatMap(id => {
        const step = settings.steps.find(entry => entry.id === settings.mappings[kind][id])
        return step ? [{ id, label: foundationTokenLabel(kind, id), value: dimensionValue(step, settings.base), detail: step.name,
          used: dimensionUsage(project, kind, id).length, locked: step.lockedValue !== undefined }] : []
      })} /> : <p className="dimension-note">No tokens in this group yet.</p>}
      <PalettePanelAction label="Add token" expanded={adding === 'token'} disabled={!settings.steps.length} onClick={() => toggleForm('token')} />
      {adding === 'token' && <form className="dimension-form" onSubmit={addToken}>
        <TextInput label="Token name" name="name" autoFocus required error={error || undefined} />
        <SelectInput label="Scale step" name="step" defaultValue={selectedStep?.id}>
          {settings.steps.map(step => <option key={step.id} value={step.id}>{step.name} · {px(dimensionValue(step, settings.base))}</option>)}
        </SelectInput>
        <button type="submit" className="onboarding-button" data-primary="true">Create token</button>
      </form>}
      {kind === 'spacing' && token && <div className="dimension-off-scale">
        <h3>Raw values matching {foundationTokenLabel(kind, token)}</h3>
        <p className="dimension-note">{candidates.length ? candidates.join(', ') : 'No matching raw spacing values were found.'}</p>
      </div>}
      {kind === 'radii' && value !== undefined && <div className="dimension-off-scale">
        <h3>Nested shapes</h3><p className="dimension-note">For a nested shape, subtract its inset from the outer radius, with a minimum of zero.</p>
        <p>Example with a 4px inset · {px(value)} outer → {px(Math.max(0, value - 4))} inner</p>
      </div>}
      {sizeTargets.length > 0 && <div className="dimension-off-scale"><h3>Target sizes</h3><ul className="dimension-checks">
        {sizeTargets.map(token => {
          const step = settings.steps.find(entry => entry.id === settings.mappings[kind][token])
          if (!step) return null
          const targetSize = dimensionValue(step, settings.base)
          return <ComplianceRow key={token} size="compact" check={foundationTokenLabel(kind, token)} value={px(targetSize)}
            result={targetSize < 44 ? 'warning' : 'pass'} />
        })}
      </ul><p className="dimension-note">Control tokens are compared with the 44px project target. Check actual hit areas in context.</p></div>}
    </DimensionPanel>
    <DimensionPanel title={token ? foundationTokenLabel(kind, token) : 'Token editor'} className="dimension-inspector">
      {token && selectedStep && value !== undefined ? <>
        <p className="dimension-note">Uses scale/{selectedStep.name} · {px(value)}.</p>
        <a href={`#foundations/dimensions/scale/${encodeURIComponent(selectedStep.id)}`}>Open shared step</a>
        <div><h3>Points to step</h3><div className="dimension-step-picker" role="group" aria-label="Scale steps">
          {settings.steps.map(step => <button key={step.id} type="button" aria-pressed={step.id === selectedStep.id}
            onClick={() => changeMapping(token, step.id)}><strong>{step.name}</strong><small>{px(dimensionValue(step, settings.base))}</small></button>)}
        </div></div>
        <div><h3>Preview</h3><DimensionPreview kind={kind} value={value} /></div>
        <div><h3>Checks</h3><ul className="dimension-checks">
          <ComplianceRow size="compact" check="Mapped to the shared scale" result="pass" />
          {tokens.length > 1 && <ComplianceRow size="compact" check="Steps increase in group order" result={outOfOrder ? 'warning' : 'pass'} />}
        </ul></div>
        <div><h3>Used by</h3><p className="dimension-note">{users.join(', ') || 'No components, patterns or layouts use this token.'}</p></div>
      </> : <p className="dimension-note">Select a token to map it to the shared scale.</p>}
    </DimensionPanel>
  </div>
}

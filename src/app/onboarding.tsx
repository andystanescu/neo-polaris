import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { TextInput } from './form-fields.tsx'
import { PolarisCompass } from './polaris-compass.tsx'
import { phaseOneProject } from '../fixtures/phase-one.ts'
import { emptyWorkspaceProject, foundationAreas, readWorkspaceTokens } from '../domain/workspace-import.ts'
import type { FoundationImport } from '../domain/workspace-import.ts'
import type { Project } from '../domain/project.ts'
import arrowLeft from './assets/icon-arrow-left.svg'
import arrowRight from './assets/icon-arrow-right.svg'
import check from './assets/icon-check.svg'
import layers from './assets/icon-layers.svg'
import palette from './assets/icon-palette.svg'
import plus from './assets/icon-plus.svg'

export type NavigatorProfile = { name: string }
export type WorkspaceDraft = { name: string; madeBy: string; project: Project }

const steps = ['Workspace', 'Start', 'Review', 'Import'] as const
const colourTokenCount = Object.values(phaseOneProject.foundations).reduce((count, group) => count + Object.keys(group).length, 0)
const choices = [
  { id: 'json', label: 'Import a JSON file', detail: 'Import colour and pixel dimension tokens from a local file.', icon: layers },
  { id: 'defaults', label: 'Use Polaris defaults', detail: `${colourTokenCount} foundation tokens and the Phase 1 starter composition.`, icon: palette },
  { id: 'empty', label: 'Start empty', detail: 'The Polaris structure with nothing in it. You build every token yourself.', icon: plus },
] as const

type StartChoice = (typeof choices)[number]['id']
type Area = keyof typeof foundationAreas
const areaKeys = Object.keys(foundationAreas) as Area[]

function Icon({ src, size = 20 }: { src: string; size?: number }) {
  return <img className="onboarding-icon" src={src} width={size} height={size} alt="" />
}

function Action({ children, direction = 'forward', primary = true, onClick, type = 'button', disabled }: {
  children: ReactNode; direction?: 'forward' | 'back'; primary?: boolean
  onClick?: () => void; type?: 'submit' | 'button'; disabled?: boolean
}) {
  return <button className="onboarding-button" data-primary={primary} type={type} onClick={onClick} disabled={disabled}>
    <Icon src={direction === 'forward' ? arrowRight : arrowLeft} />{children}
  </button>
}

function Header({ navigator, step, skipReview }: { navigator: NavigatorProfile; step?: number; skipReview?: boolean }) {
  const initials = navigator.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
  return <header className="onboarding-header">
    <div className="onboarding-brand"><PolarisCompass width={32} height={32} /><span>Polaris</span></div>
    {step && <ol className="onboarding-steps" aria-label="Onboarding progress">
      {steps.map((label, index) => {
        const current = step === index + 1
        const done = step > index + 1 && !(index === 2 && skipReview)
        return <li key={label} aria-current={current ? 'step' : undefined} data-done={done}>
          <span className="onboarding-step-number" aria-hidden="true">{done ? <Icon src={check} size={16} /> : index + 1}</span>
          <span>{label}{done && <span className="sr-only"> completed</span>}{index === 2 && skipReview && <span className="sr-only"> skipped</span>}</span>
        </li>
      })}
    </ol>}
    <div className="onboarding-user"><span className="onboarding-avatar" aria-hidden="true">{initials}</span>{navigator.name}</div>
  </header>
}

export function Onboarding({ navigator, onComplete }: { navigator: NavigatorProfile; onComplete: (draft: WorkspaceDraft) => void }) {
  const [step, setStep] = useState(1)
  const [name, setName] = useState('')
  const [madeBy, setMadeBy] = useState('')
  const [nameError, setNameError] = useState<string>()
  const [start, setStart] = useState<StartChoice>('defaults')
  const [file, setFile] = useState<File>()
  const [fileError, setFileError] = useState<string>()
  const [reading, setReading] = useState(false)
  const [imported, setImported] = useState<FoundationImport>()
  const [included, setIncluded] = useState<Area[]>([])
  const [project, setProject] = useState<Project>()
  const heading = useRef<HTMLHeadingElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const importCount = included.reduce((count, area) => count + Object.keys(imported?.foundations[area] ?? {}).length, 0)

  useEffect(() => { heading.current?.focus() }, [step])

  useEffect(() => {
    if (step !== 4) return
    const frame = requestAnimationFrame(() => {
      if (start === 'defaults') { setProject(structuredClone(phaseOneProject)); return }
      if (!imported) return
      const foundations = { ...emptyWorkspaceProject.foundations }
      for (const area of included) Object.assign(foundations, { [area]: imported.foundations[area] })
      setProject({ ...emptyWorkspaceProject, foundations })
    })
    return () => cancelAnimationFrame(frame)
  }, [step, start, included, imported])

  function chooseFile(candidate?: File) {
    setFileError(undefined)
    setFile(candidate)
  }

  async function readFile() {
    if (!file || reading) return
    if (file.size > 5_000_000 || !/\.json$/i.test(file.name)) {
      setFileError('Choose a JSON tokens file up to 5 MB.')
      return
    }
    setReading(true)
    setFileError(undefined)
    try {
      const result = readWorkspaceTokens(await file.text())
      setImported(result)
      setIncluded(areaKeys.filter(area => Object.keys(result.foundations[area]).length))
      setStep(3)
    } catch (error) {
      setFileError(error instanceof SyntaxError ? 'Could not read this JSON file. Check the format and try again.'
        : error instanceof Error ? error.message : 'Could not read this file.')
    } finally { setReading(false) }
  }

  const title = step === 1 ? 'Define your workspace' : step === 2 ? 'How do you want to start?'
    : step === 3 ? 'Review what Polaris found' : project ? 'Polaris is ready' : 'Importing into Polaris'
  const description = step === 1 ? 'A workspace holds one design system: its tokens, components, patterns and versions. Give it a name to get started.'
    : step === 2 ? 'Pick a starting point for Polaris. Everything can be changed afterwards, and nothing is shared until you publish v1.0.'
    : step === 3 ? `Read from ${file?.name}. Untick anything you do not want. Nothing is imported until you press Import.`
    : start === 'defaults' ? 'Set up a draft with the Polaris Phase 1 defaults.' : `${importCount} selected tokens from ${file?.name}.`

  return <div className="onboarding">
    <Header navigator={navigator} step={step} skipReview={step === 4 && start === 'defaults'} />
    <main className="onboarding-body" data-wide={step === 3} aria-labelledby="onboarding-title">
      <div className="onboarding-heading">
        <p className="onboarding-overline">Step {step} of {steps.length}</p>
        <h1 id="onboarding-title" ref={heading} tabIndex={-1}>{title}</h1>
        <p>{description}</p>
      </div>
      {step === 1 && <form className="onboarding-form" noValidate onSubmit={event => {
        event.preventDefault()
        if (!name.trim()) {
          setNameError('Enter a workspace name.')
          nameField.current?.focus()
          return
        }
        setName(name.trim())
        setMadeBy(madeBy.trim())
        setStep(2)
      }}>
        <section className="onboarding-panel" aria-labelledby="onboarding-workspace">
          <h2 id="onboarding-workspace">Workspace</h2>
          <div className="onboarding-fields">
            <TextInput ref={nameField} label="Workspace name" required value={name}
              helper="Required. Shown in the sidebar and every version." error={nameError}
              onChange={event => { setName(event.currentTarget.value); setNameError(undefined) }} />
            <TextInput label="Made by (optional)" value={madeBy} helper="Shown alongside the workspace name." error={undefined}
              onChange={event => setMadeBy(event.currentTarget.value)} />
          </div>
        </section>
        <div className="onboarding-actions"><Action type="submit">Continue</Action></div>
      </form>}
      {step === 2 && <>
        <fieldset className="onboarding-panel onboarding-choices" disabled={reading}>
          <legend className="sr-only">Choose a starting point</legend>
          {choices.map(choice => <label key={choice.id} className="onboarding-row" data-selected={choice.id === start}>
            <input className="sr-only" type="radio" name="workspace-start" value={choice.id} checked={choice.id === start}
              onChange={() => { setStart(choice.id); setImported(undefined) }} />
            <span className="onboarding-tile"><Icon src={choice.icon} /></span>
            <span className="onboarding-grow"><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            {choice.id === start && <Icon src={check} size={16} />}
          </label>)}
        </fieldset>
        {start === 'json' && <section className="onboarding-panel" aria-labelledby="onboarding-tokens-file">
          <h2 id="onboarding-tokens-file">Tokens file</h2>
          <div className="onboarding-drop" onDragOver={event => event.preventDefault()} onDrop={event => {
            event.preventDefault()
            if (!reading) chooseFile(event.dataTransfer.files[0])
          }}>
            <Icon src={layers} size={28} />
            <strong>{file?.name ?? 'Drop a tokens file here'}</strong>
            <input ref={filePicker} type="file" accept=".json,application/json" hidden onChange={event => {
              chooseFile(event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }} />
            <button className="onboarding-button" type="button" disabled={reading} onClick={() => filePicker.current?.click()}>
              {file ? 'Choose another file' : 'Choose file'}
            </button>
            <small>Design tokens JSON, up to 5 MB.</small>
          </div>
          {fileError && <p role="alert" className="onboarding-error">{fileError}</p>}
        </section>}
        <div className="onboarding-actions">
          <Action direction="back" primary={false} disabled={reading} onClick={() => setStep(1)}>Back</Action>
          <Action disabled={reading || (start === 'json' && !file)} onClick={() => {
            if (start === 'json') { void readFile(); return }
            if (start === 'empty') { onComplete({ name, madeBy, project: emptyWorkspaceProject }); return }
            setStep(4)
          }}>{start === 'json' ? reading ? 'Reading file…' : 'Read file' : 'Continue'}</Action>
        </div>
      </>}
      {step === 3 && imported && <>
        <section className="onboarding-panel onboarding-file">
          <span className="onboarding-tile" aria-hidden="true">{'{ }'}</span>
          <div className="onboarding-grow"><strong>{file?.name}</strong><small>{Math.max(1, Math.round((file?.size ?? 0) / 1000))} KB · Design tokens JSON</small></div>
          <button className="onboarding-button" type="button" onClick={() => { setFile(undefined); setStep(2) }}>Replace file</button>
        </section>
        <div className="onboarding-badges"><span className="onboarding-badge">{importCount} selected</span>
          {!!imported.skipped && <span className="onboarding-badge" data-warning="true">{imported.skipped} unsupported · skipped</span>}
        </div>
        <section className="onboarding-panel">
          <table className="onboarding-table">
            <caption className="sr-only">Review imported token groups</caption>
            <thead><tr><th scope="col">Area</th><th scope="col">Found</th><th scope="col">Status</th></tr></thead>
            <tbody>{areaKeys.filter(area => Object.keys(imported.foundations[area]).length).map(area => <tr key={area}>
              <td><label><input type="checkbox" checked={included.includes(area)} onChange={event =>
                setIncluded(event.currentTarget.checked ? [...included, area] : included.filter(item => item !== area))} />
                {foundationAreas[area]}</label></td>
              <td>{Object.keys(imported.foundations[area]).length} tokens</td>
              <td><span className="onboarding-badge" data-success="true">Ready</span></td>
            </tr>)}</tbody>
          </table>
        </section>
        <section className="onboarding-panel">
          <h2>What happens when you import</h2>
          <p>{importCount} selected tokens will be added to your draft.</p>
        </section>
        <div className="onboarding-actions">
          <Action direction="back" primary={false} onClick={() => setStep(2)}>Back</Action>
          <Action disabled={!importCount} onClick={() => setStep(4)}>Import {importCount} {importCount === 1 ? 'token' : 'tokens'}</Action>
        </div>
      </>}
      {step === 4 && <>
        <section className="onboarding-panel">
          <h2 role="status">{project ? 'Draft ready' : 'Preparing your draft…'}</h2>
          <progress aria-label="Draft preparation" max={100} value={project ? 100 : undefined} />
          {project && <ul className="onboarding-list">
            {areaKeys.filter(area => Object.keys(project.foundations[area]).length).map(area => <li className="onboarding-result-row" key={area}>
              <Icon src={check} size={16} /><span className="onboarding-grow">{foundationAreas[area]}</span>
              <small>{Object.keys(project.foundations[area]).length} tokens</small>
            </li>)}
          </ul>}
        </section>
        <div className="onboarding-actions"><Action disabled={!project} onClick={() => {
          if (project) onComplete({ name, madeBy, project })
        }}>Go to Home</Action></div>
      </>}
    </main>
  </div>
}

export function WorkspaceHome({ navigator, workspace }: { navigator: NavigatorProfile; workspace: WorkspaceDraft }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus() }, [])
  const tokens = Object.values(workspace.project.foundations).reduce((count, group) => count + Object.keys(group).length, 0)
  return <div className="onboarding">
    <Header navigator={navigator} />
    <main className="onboarding-body" aria-labelledby="workspace-home">
      <div className="onboarding-heading">
        <p className="onboarding-overline">Home</p>
        <h1 ref={title} tabIndex={-1} id="workspace-home">{workspace.name}</h1>
        {workspace.madeBy && <p>by {workspace.madeBy}</p>}
      </div>
      <section className="onboarding-panel" aria-labelledby="workspace-draft">
        <h2 id="workspace-draft">Workspace draft</h2>
        <p>{tokens} foundation {tokens === 1 ? 'token' : 'tokens'} · {Object.keys(workspace.project.entities).length} library items</p>
      </section>
    </main>
  </div>
}

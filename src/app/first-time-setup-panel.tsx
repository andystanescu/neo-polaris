import { firstTimeSetup, type WorkspaceDraft } from '../domain/first-time-setup.ts'
import { SetupStep } from './setup-step.tsx'

export const setupItems = [
  { id: 'workspace', title: 'Name the workspace', detail: 'Give your design system a name and an author.', area: 'home' },
  { id: 'colours', title: 'Set the brand colour', detail: 'Define a colour in your workspace palette.', area: 'foundations' },
  { id: 'typography', title: 'Choose type families', detail: 'Define a type style and its font family.', area: 'foundations' },
  { id: 'dimensions', title: 'Check spacing and sizes', detail: 'Define spacing, sizes and corner radii.', area: 'foundations' },
  { id: 'icons', title: 'Import icons', detail: 'Add an SVG to your workspace icon library.', area: 'foundations' },
  { id: 'firstVersion', title: 'Save the first system version', detail: 'Keep a snapshot of your design system.', area: 'library' },
] as const
export type SetupItem = typeof setupItems[number]

export function FirstTimeSetupPanel({ workspace }: { workspace?: WorkspaceDraft | undefined }) {
  const { steps, showSection } = firstTimeSetup(workspace)
  if (!showSection) return null
  const current = setupItems.find(item => !steps[item.id])
  return <section className="setup-panel" aria-labelledby="setup-title">
    <header><h2 id="setup-title">Set up Polaris</h2><span className="setup-badge">
      {setupItems.filter(item => steps[item.id]).length} of {setupItems.length} done</span></header>
    <p>Six steps to your first saved system version. Work through them in any order. The first unfinished step is highlighted.</p>
    <ol>{setupItems.map((item, index) => <li key={item.id}><SetupStep number={index + 1} title={item.title}
      detail={item.id === 'workspace' && steps.workspace ? `${workspace?.name} by ${workspace?.madeBy}` : item.detail}
      status={steps[item.id] ? 'Done' : current === item ? 'Current' : 'To do'} href={`#${item.area}/setup/${item.id}`} /></li>)}</ol>
  </section>
}

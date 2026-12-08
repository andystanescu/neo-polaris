import type { InputFormat } from './text-input-design.ts'

const interaction = ['Default', 'Hover', 'Pressed', 'Focus', 'Focus visible', 'Disabled'] as const
const feedback = ['Info', 'Success', 'Warning', 'Error']
export const behaviourDefinitions = {
  actionable: { label: 'Interactive action', states: interaction },
  selectable: { label: 'Selection', states: ['Selected', 'Unselected', ...interaction] },
  navigation: { label: 'Navigation', states: ['Current', ...interaction] },
  disclosure: { label: 'Disclosure', states: ['Expanded', 'Collapsed', ...interaction] },
  split: { label: 'Separate disclosure action', states: ['Expanded', 'Collapsed'] },
  async: { label: 'Asynchronous action or data', states: ['Loading', 'Success', 'Error'] },
  validation: { label: 'Validation', states: ['Valid', 'Invalid', 'Validating', 'Error'] },
  readOnly: { label: 'Read-only', states: ['Read-only'] },
  multiple: { label: 'Multiple selection', states: [] },
  radio: { label: 'Exclusive choice', states: [] },
  mixed: { label: 'Mixed checkbox value', states: ['Mixed'] },
  searchable: { label: 'Searchable options', states: ['No results'] },
  removable: { label: 'Removable', states: [...interaction, 'Removed'] },
  dismissible: { label: 'Dismissible', states: [...interaction, 'Visible', 'Dismissed'] },
  manual: { label: 'Manual keyboard activation', states: [] },
  status: { label: 'Status indicator', states: feedback },
} as const
export type ComponentBehaviour = keyof typeof behaviourDefinitions
export type ComponentBehaviours = Partial<Record<ComponentBehaviour, boolean>>
type TypeDefinition = { description: string; states: readonly string[]; behaviours: readonly ComponentBehaviour[] }
export const componentTypeDefinitions = {
  Button: { description: 'Triggers an action', states: interaction, behaviours: ['disclosure', 'split', 'async'] },
  'Text Input': { description: 'Lets people enter text', states: ['Default', 'Focus', 'Focus visible', 'Disabled', 'Empty', 'Filled'], behaviours: ['readOnly', 'validation'] },
  Switch: { description: 'Turns a setting on or off', states: [...interaction, 'On', 'Off'], behaviours: [] },
  'List Item': { description: 'Displays an entry in a list', states: ['Default'], behaviours: ['actionable', 'selectable', 'navigation', 'disclosure', 'async'] },
  Tag: { description: 'Labels, filters or removes an item', states: ['Default'], behaviours: ['selectable', 'disclosure', 'removable', 'status'] },
  Segment: { description: 'An option in a segmented track', states: interaction, behaviours: ['selectable', 'multiple'] },
  'Choice Control': { description: 'A checkbox or radio option', states: interaction, behaviours: ['radio', 'mixed'] },
  Select: { description: 'Opens a list of choices', states: [...interaction, 'Expanded', 'Collapsed'], behaviours: ['multiple', 'searchable', 'async'] },
  Tab: { description: 'Selects an associated panel', states: [...interaction, 'Selected', 'Unselected'], behaviours: ['manual'] },
  Card: { description: 'Groups related content in a surface', states: ['Default'], behaviours: ['actionable', 'selectable'] },
  Badge: { description: 'Shows a short status, count, or version', states: ['Default'], behaviours: ['status'] },
  Message: { description: 'Communicates feedback or status', states: ['Default', ...feedback], behaviours: ['dismissible'] },
  Dialog: { description: 'Opens a focused task in an overlay', states: [...interaction, 'Open', 'Closed'], behaviours: ['dismissible'] },
  Tooltip: { description: 'Shows a brief description on hover or focus', states: ['Default', 'Hover', 'Focus', 'Focus visible', 'Open', 'Closed'], behaviours: [] },
  'File Upload': { description: 'Lets people choose files to upload', states: [...interaction, 'Empty', 'Filled'], behaviours: ['multiple', 'async'] },
  Progress: { description: 'Shows the progress of a task', states: ['Default', 'In progress', 'Complete', 'Failed', 'Loading'], behaviours: [] },
  Skeleton: { description: 'Reserves space while content loads', states: ['Default', 'Loading', 'Ready'], behaviours: [] },
  Avatar: { description: 'Represents a person or account', states: ['Default', 'Loading', 'Ready'], behaviours: ['actionable'] },
} as const satisfies Record<string, TypeDefinition>
export type ComponentType = keyof typeof componentTypeDefinitions
export const componentTypes = Object.keys(componentTypeDefinitions) as ComponentType[]
const standardSemantics = ['Active', 'Selected', 'Unselected', 'Current', 'On', 'Off', 'Expanded', 'Collapsed', 'Empty', 'Filled',
  'Read-only', 'Masked', 'Revealed', 'Valid', 'Invalid', 'Validating', 'Loading', 'Checked', 'Unchecked', 'Mixed',
  'Open', 'Closed', 'Visible', 'Dismissed', 'Removed', 'No results', 'In progress', 'Complete', 'Failed', 'Ready', ...feedback]
const combinable = new Set(standardSemantics.map(state => state.toLowerCase()))
const orderedAtoms = [...standardSemantics, ...interaction].map(state => state.toLowerCase())
const knownAtoms = new Set(orderedAtoms)

export function componentStateKey(name: string) {
  const normalized = name.trim().toLowerCase().replace(/^active\s*\+?\s*(hover|focus)$/, 'active + $1')
  const atoms = normalized.split(/\s*\+\s*/)
  return atoms.every(atom => knownAtoms.has(atom))
    ? [...new Set(atoms)].sort((a, b) => orderedAtoms.indexOf(a) - orderedAtoms.indexOf(b)).join(' + ') : normalized
}

export function componentStateHas(state: string, feature: string) {
  return state.split(/\s*\+\s*/).includes(feature)
}

export function isStandardComponentState(state: string) {
  return state.split(' + ').every(atom => knownAtoms.has(atom))
}

export function componentStateChoices(type: ComponentType, options: {
  inputFormat?: InputFormat | undefined; persistent?: boolean; behaviours?: ComponentBehaviours; reveal?: boolean
}) {
  const enabled = options.behaviours ?? {}
  const definition: TypeDefinition = componentTypeDefinitions[type]
  const states = [...new Set([...definition.states, ...definition.behaviours
    .filter(behaviour => enabled[behaviour] && (behaviour !== 'mixed' || !enabled.radio))
    .flatMap(behaviour => behaviourDefinitions[behaviour].states)])]
  if (type === 'Text Input' && options.inputFormat !== 'textarea') states.push('Hover')
  if (type === 'Text Input' && options.inputFormat === 'password') states.push('Masked', ...(options.reveal ? ['Revealed'] : []))
  if (type === 'Choice Control') states.push(...(enabled.radio ? ['Selected', 'Unselected'] : ['Checked', 'Unchecked']))
  if (options.persistent) states.push('Active', 'On', 'Off')
  const combinations = states.filter(state => combinable.has(state.toLowerCase()) &&
    !['Dismissed', 'Removed', 'Closed', 'Read-only'].includes(state)).flatMap(state =>
    ['Hover', 'Focus', 'Focus visible', 'Pressed', 'Disabled'].filter(feature => states.includes(feature) &&
      (state !== 'Loading' || feature !== 'Pressed') &&
      (feature !== 'Pressed' || ['On', 'Off', 'Selected', 'Unselected', 'Active', 'Checked', 'Unchecked'].includes(state)))
      .map(feature => state + ' + ' + feature))
  if (type === 'Text Input' && enabled.validation) combinations.push('Filled + Invalid', 'Empty + Invalid', 'Filled + Invalid + Focus visible')
  return [...new Set([...states, ...combinations])]
}

export function matchingPreviewState(candidates: readonly { name: string; behaviour: string }[], features: ReadonlySet<string>) {
  const rank = (atoms: string[]) => atoms.length * 10 +
    (atoms.includes('pressed') ? 5 : atoms.includes('focus visible') ? 4 : atoms.includes('focus') ? 3 : atoms.includes('hover') ? 2 : 1)
  let closest: { name: string; score: number } | undefined
  for (const { name, behaviour } of candidates) {
    const atoms = behaviour.split(' + ')
    if (!atoms.every(atom => features.has(atom))) continue
    const score = rank(atoms)
    if (!closest || score > closest.score) closest = { name, score }
  }
  return closest?.name
}

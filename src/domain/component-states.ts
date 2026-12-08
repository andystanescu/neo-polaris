import type { ComponentType } from './component-editor.ts'
import { inputStates, type InputFormat } from './text-input-design.ts'

const interaction = ['Default', 'Hover', 'Pressed', 'Focus', 'Focus visible', 'Disabled'] as const
const feedback = ['Info', 'Success', 'Warning', 'Error']
const typeStates: Record<ComponentType, readonly string[]> = {
  Button: [...interaction, 'Loading', 'Success', 'Error'],
  'Text Input': [...interaction, 'Empty', 'Filled', 'Read-only', 'Valid', 'Invalid', 'Validating'],
  Switch: [...interaction, 'On', 'Off'],
  'List Item': [...interaction, 'Selected', 'Unselected', 'Current', 'Loading'],
  Tag: ['Default', ...feedback],
  Segment: [...interaction, 'Selected', 'Unselected', 'Current'],
}
const standardSemantics = ['Active', 'Selected', 'Unselected', 'Current', 'On', 'Off', 'Expanded', 'Collapsed', 'Empty', 'Filled',
  'Read-only', 'Masked', 'Revealed', 'Valid', 'Invalid', 'Validating', 'Loading', ...feedback]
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
  inputFormat?: InputFormat | undefined; filter?: boolean; more?: boolean; persistent?: boolean
}) {
  const states = type === 'Text Input' && options.inputFormat
    ? [...inputStates[options.inputFormat], 'Focus visible', 'Empty', 'Read-only', 'Valid', 'Invalid', 'Validating',
      ...(options.inputFormat === 'password' ? ['Masked'] : [])]
    : type === 'Tag' && options.filter
      ? [...interaction.filter(state => state !== 'Disabled' || !options.more), ...(options.more ? ['Expanded', 'Collapsed'] : ['Selected', 'Unselected'])]
      : [...typeStates[type]]
  if (options.persistent) states.push('Active')
  const combinations = states.filter(state => combinable.has(state.toLowerCase())).flatMap(state =>
    ['Hover', 'Focus', 'Focus visible', 'Pressed', 'Disabled'].filter(feature => states.includes(feature) &&
      (feature !== 'Pressed' || ['on', 'off', 'selected', 'unselected', 'active'].includes(state.toLowerCase())))
      .map(feature => state + ' + ' + feature))
  if (type === 'Text Input') combinations.push('Filled + Invalid', 'Empty + Invalid', 'Filled + Invalid + Focus visible')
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

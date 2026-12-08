import { catalogueStateLabels, componentVariantBehaviours, openComponent } from './component-editor.ts'
import { componentStateKey } from './component-states.ts'
import { figmaComponentType, figmaSourceStateDetails } from './figma-component-types.ts'
import type { ComponentVersion, Entity } from './project.ts'

const stateCategories = {
  Interaction: ['hover', 'focus', 'focus visible', 'pressed', 'disabled'],
  Selection: ['selected', 'unselected', 'current'],
  Toggle: ['on', 'off', 'checked', 'unchecked', 'mixed'],
  Disclosure: ['open', 'closed', 'expanded', 'collapsed'],
  Input: ['empty', 'filled', 'read-only', 'masked', 'revealed'],
  Validation: ['valid', 'invalid', 'validating'],
  Feedback: ['info', 'success', 'warning', 'error'],
  'Data and progress': ['loading', 'ready', 'empty', 'no results', 'in progress', 'complete', 'failed'],
  'Drag and drop': ['dragging', 'valid drop target', 'invalid drop target'],
} as const

export type ComponentStateCategory = keyof typeof stateCategories
export const componentStateCategories = Object.keys(stateCategories) as ComponentStateCategory[]

const sourceAliases: Readonly<Partial<Record<string, string>>> = {
  'read only': 'read-only', indeterminate: 'mixed', 'current fails': 'error',
  'drag over': 'valid drop target', 'drag rejected': 'invalid drop target', uploading: 'in progress',
  saving: 'in progress', pass: 'success', fail: 'error', danger: 'error', healthy: 'success',
}

export function catalogueStateCategories(entity: Entity, version?: ComponentVersion, mappedDraft?: ComponentVersion): ComponentStateCategory[] {
  if (entity.kind !== 'component') return []
  const component = version?.editor ? version : mappedDraft ?? version
  const settings = component && openComponent(component)
  const type = settings?.type
  const stateLabels = settings ? catalogueStateLabels(settings) : []
  // Use source-only states for unconfigured drafts. Once configured, the editor owns the state matrix.
  const sourceStates = version?.editor ? [] : entity.figmaDraft?.properties.flatMap(property => {
    const key = property.name.split('#')[0]?.toLowerCase().trim() ?? ''
    if (['state', 'status', 'tone', 'result', 'rating'].includes(key)) return property.options
    if (key === 'checked' && settings && (settings.type === 'Segment' ||
      settings.variants.some(variant => componentVariantBehaviours(settings, variant).radio))) return ['Selected']
    if (['selected', 'current', 'checked', 'expanded', 'open'].includes(key)) return [key, ...property.options]
    return []
  }) ?? []
  const sourceDetails = !version?.editor || type === figmaComponentType(entity) ? figmaSourceStateDetails(entity) : []
  const atoms = new Set([...stateLabels, ...sourceStates, ...sourceDetails].flatMap(state =>
    componentStateKey(state).split(/\s*\+\s*/).map(atom => sourceAliases[atom] ?? atom)))
  if (type === 'File Upload') atoms.add('valid drop target')
  return componentStateCategories.filter(category => stateCategories[category].some(state => {
    if (state === 'empty' && category === 'Data and progress' && type === 'Text Input') return false
    if (state === 'empty' && category === 'Input' && type !== 'Text Input' && type !== 'File Upload') return false
    return atoms.has(state)
  }))
}

import { displayPalette, primitiveShadeSteps, splitColours, type ColourWorkingDraft } from './colours.ts'
import { changedDocSections } from './documentation.ts'
import type { ColourToken } from './foundations.ts'

const mappingFields = ['light', 'dark', 'background', 'direct', 'darkDirect'] as const

export function summariseColourDraftChanges(saved: ColourWorkingDraft, draft: ColourWorkingDraft) {
  const before = splitColours(saved.colours), after = splitColours(draft.colours)
  const savedPalettes = new Map(before.palettes.map(palette => [palette.id, palette]))
  const draftPalettes = new Map(after.palettes.map(palette => [palette.id, palette]))
  const savedLocks = new Set(saved.locks), draftLocks = new Set(draft.locks)
  const palettes = [...new Set([...savedPalettes.keys(), ...draftPalettes.keys()])].flatMap(id => {
    const oldName = saved.names[id] ?? displayPalette(id)
    const newName = draft.names[id] ?? displayPalette(id)
    const changed = oldName !== newName || (saved.methods[id] ?? 'oklch') !== (draft.methods[id] ?? 'oklch') || primitiveShadeSteps.some(shade => {
      const token: ColourToken = `colour.${id}.${shade}`
      return savedPalettes.get(id)?.shades[shade] !== draftPalettes.get(id)?.shades[shade] || savedLocks.has(token) !== draftLocks.has(token)
    })
    return changed ? [{ id, name: draftPalettes.has(id) ? newName : oldName }] : []
  })

  const savedSemantic = new Map(before.semantic), draftSemantic = new Map(after.semantic)
  const semanticTokens = new Set([...savedSemantic.keys(), ...draftSemantic.keys(),
    ...Object.keys(saved.bindings) as ColourToken[], ...Object.keys(draft.bindings) as ColourToken[]])
  const semantic = [...semanticTokens].some(token => {
    const oldMapping = saved.bindings[token], newMapping = draft.bindings[token]
    if (mappingFields.some(field => oldMapping?.[field] !== newMapping?.[field])) return true
    const oldValue = saved.colours[token], newValue = draft.colours[token]
    if ((oldValue === undefined) !== (newValue === undefined)) return true
    // Mapped values can change when a primitive shade moves without a semantic edit.
    const light = oldMapping?.light
    return !(oldMapping?.direct || light && (saved.colours[light] || draft.colours[light])) && oldValue !== newValue
  }) || [...new Set([...Object.keys(saved.groups), ...Object.keys(draft.groups)])].some(key => saved.groups[key] !== draft.groups[key])

  const savedExclusions = new Set(saved.excludedPairs)
  const draftExclusions = new Set(draft.excludedPairs)
  return { palettes, semantic, docs: changedDocSections(saved.documentation, draft.documentation).length > 0,
    contrast: savedExclusions.size !== draftExclusions.size || [...draftExclusions].some(pair => !savedExclusions.has(pair)) }
}

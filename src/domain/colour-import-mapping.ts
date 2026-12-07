import { colourTokenPath, paletteTokens, splitColours, type Colours, type SemanticBindings } from './colours.ts'
import type { ColourToken } from './foundations.ts'

export function primitiveColours(colours: Colours, bindings: SemanticBindings = {}) {
  return new Map(splitColours(colours).palettes.flatMap(({ id }) => [...paletteTokens(id)].flatMap(token => {
    const value = colours[token]
    return value && !bindings[token] ? [[token, value] as const] : []
  })))
}

function referencePath(name: string) {
  return name.trim().toLowerCase().replace(/\s*[./]\s*/g, '.')
    .replace(/^(?:(?:colou?rs?|primitives?|palettes?)\.)+/, '')
}

export function primitiveReferenceLookup(primitives: ReadonlyMap<ColourToken, string>) {
  const paths = new Map<string, ColourToken | undefined>()
  for (const token of primitives.keys()) {
    const path = referencePath(token)
    paths.set(path, paths.has(path) ? undefined : token)
  }
  return (token: ColourToken) => primitives.has(token) ? token : paths.get(referencePath(token))
}

export function existingSemanticColourLookup(colours: Colours) {
  const paths = new Map<string, ColourToken | undefined>()
  for (const [token] of splitColours(colours).semantic) {
    const path = colourTokenPath(token)
    paths.set(path, paths.has(path) ? undefined : token)
  }
  return (token: ColourToken) => Object.hasOwn(colours, token) ? token : paths.get(colourTokenPath(token)) ?? token
}

export function comparableColour(value: string) {
  const hex = value.slice(1).toLowerCase()
  const full = hex.length <= 4 ? [...hex].map(digit => digit.repeat(2)).join('') : hex
  return full.length === 6 ? full + 'ff' : full
}

export type ColourSource = { value: string; reference: ColourToken | undefined; ambiguous?: true }
export type ColourSources = Readonly<Partial<Record<ColourToken, { light?: ColourSource; dark?: ColourSource }>>>
export type UnmappedColourAlias = { token: ColourToken; mode: 'light' | 'dark'; reason: string }

export function matchImportedColourBindings(sources: ColourSources, bindings: SemanticBindings, existing: Colours, finalColours: Colours,
  jsonReport?: UnmappedColourAlias[]): SemanticBindings {
  const merged = { ...bindings }
  const primitives = primitiveColours(jsonReport ? finalColours : existing, bindings)
  const reference = primitiveReferenceLookup(primitives)
  const byValue = new Map<string, ColourToken[]>()
  for (const [token, value] of primitives) {
    const finalValue = finalColours[token]
    const hex = comparableColour(value)
    if (!finalValue || comparableColour(finalValue) !== hex) continue
    const matches = byValue.get(hex) ?? []
    matches.push(token)
    byValue.set(hex, matches)
  }
  for (const [token, inputs] of Object.entries(sources)) {
    if (!inputs) continue
    const key = token as ColourToken
    const next = { ...merged[key] }
    for (const mode of ['light', 'dark'] as const) {
      const source = inputs[mode]
      if (!source) continue
      const direct = mode === 'light' ? 'direct' : 'darkDirect'
      const candidates = byValue.get(comparableColour(source.value)) ?? []
      const previous = next[mode]
      const named = source.reference && reference(source.reference)
      const match = source.ambiguous ? undefined : source.reference && (named || jsonReport) ? candidates.find(candidate => candidate === named)
        : previous && candidates.includes(previous) ? previous : candidates.length === 1 ? candidates[0] : undefined
      if (!match && jsonReport && (source.reference || source.ambiguous)) {
        const reason = source.ambiguous ? 'The files give this token different primitive aliases.'
          : named ? `${named} does not match the exported colour (${source.value}).`
          : `No unique primitive matches ${source.reference}.`
        jsonReport.push({ token: key, mode, reason })
      }
      delete next[mode]
      delete next[direct]
      if (match) next[mode] = match
      else if (mode === 'dark' && (!inputs.light ||
        comparableColour(inputs.light.value) !== comparableColour(source.value))) next.darkDirect = source.value
    }
    if (Object.keys(next).length) merged[key] = next
    else delete merged[key]
  }
  return merged
}

import type { FoundationKind, Foundations } from './foundations.ts'
import type { Project } from './project.ts'

type ImportArea = FoundationKind

export type FoundationImport = {
  foundations: Foundations
  skipped: number
}

export const foundationAreas = {
  colours: 'Colours',
  spacing: 'Spacing',
  radii: 'Radius',
  breakpoints: 'Breakpoints',
} satisfies Record<ImportArea, string>

export const emptyWorkspaceProject: Project = {
  schemaVersion: 1,
  foundations: { colours: {}, spacing: {}, radii: {}, breakpoints: {} },
  entities: {},
  versions: {},
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function colourValue(value: unknown) {
  const hex = isRecord(value) ? value.hex : value
  if (typeof hex === 'string' && /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(hex)) return hex
  if (!isRecord(value) || value.colorSpace !== 'srgb' || !Array.isArray(value.components)) return
  const components: unknown[] = value.components
  if (components.length !== 3 || !components.every((part): part is number =>
    typeof part === 'number' && part >= 0 && part <= 1)) return
  const alpha = value.alpha ?? 1
  if (typeof alpha !== 'number' || !(alpha >= 0 && alpha <= 1)) return
  return '#' + [...components, ...(alpha === 1 ? [] : [alpha])]
    .map(part => Math.round(part * 255).toString(16).padStart(2, '0')).join('')
}

function pixelValue(value: unknown) {
  const number = isRecord(value) && value.unit === 'px' ? value.value
    : typeof value === 'string' && /^\d+(?:\.\d+)?px$/.test(value.trim()) ? Number.parseFloat(value)
    : value
  return typeof number === 'number' && Number.isFinite(number) && number >= 0 ? number : undefined
}

export function readWorkspaceTokens(text: string): FoundationImport {
  const json: unknown = JSON.parse(text)
  if (!isRecord(json)) throw new Error('Choose a JSON file containing design tokens.')
  const colours: Record<`colour.${string}`, string> = {}
  const spacing: Record<`spacing.${string}`, number> = {}
  const radii: Record<`radius.${string}`, number> = {}
  const breakpoints: Record<`breakpoint.${string}`, number> = {}
  let skipped = 0

  function visit(node: Record<string, unknown>, path: string[], inheritedType: unknown) {
    const type = node.$type ?? node.type ?? inheritedType
    if (path.length && (Object.hasOwn(node, '$value') || Object.hasOwn(node, 'value'))) {
      const value = Object.hasOwn(node, '$value') ? node.$value : node.value
      const name = path.join('.')
      if (type === 'color' || type === 'colour') {
        const colour = colourValue(value)
        if (colour) { colours[`colour.${name}`] = colour; return }
      }
      if (type === 'dimension' || type === 'spacing' || type === 'borderRadius') {
        const size = pixelValue(value)
        if (size !== undefined) {
          if (type === 'borderRadius' || /radiu[sm]/i.test(name)) radii[`radius.${name}`] = size
          else if (/breakpoint/i.test(name)) breakpoints[`breakpoint.${name}`] = size
          else spacing[`spacing.${name}`] = size
          return
        }
      }
      skipped++
      return
    }
    for (const [key, child] of Object.entries(node)) {
      if (!key.startsWith('$') && isRecord(child)) visit(child, [...path, key], type)
    }
  }

  visit(json, [], undefined)
  const foundations = { colours, spacing, radii, breakpoints }
  if (!Object.values(foundations).some(area => Object.keys(area).length)) {
    throw new Error('The file has no supported colour or pixel dimension tokens.')
  }
  return { foundations, skipped }
}

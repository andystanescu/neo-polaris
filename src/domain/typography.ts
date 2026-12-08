import type { Documentation } from './documentation.ts'
import type { TypographyToken } from './foundations.ts'
import { foundationGroupLabel, foundationTokenGroup, foundationTokenLabel } from './catalogue.ts'

export const typographyRoles = ['Primary', 'Secondary', 'Mono', 'Accent'] as const
export type TypographyRole = typeof typographyRoles[number]
export type FontKind = 'Sans' | 'Serif' | 'Mono'
type FontDefinition = { name: string; kind: FontKind; weights: readonly number[] }
export type TypographyFamily = FontDefinition & { loaded?: readonly number[]; fallback?: string }
export type TypeCategory = { id: string; name: string; role: TypographyRole }
export type StyleSettings = { category: string; name?: string; family?: string; trackingUnit?: '%'; paragraphGap?: number; previousWeight?: number }
export type TypographySettings = {
  families: readonly TypographyFamily[]
  roles: Partial<Record<TypographyRole, string>>
  categories: readonly TypeCategory[]
  styleSettings: Partial<Record<string, StyleSettings>>
  documentation: Documentation
}
export type TypographyDesign = { styles: Readonly<Record<string, TypographyToken>>; settings: TypographySettings }
export type TypographyVersion = TypographyDesign & { savedAt: string; publishedAt?: string }

const weights = [100, 200, 300, 400, 500, 600, 700, 800, 900]
export const fontLibrary: readonly FontDefinition[] = [
  { name: 'Manrope', kind: 'Sans', weights: weights.slice(1, 8) },
  { name: 'Inter', kind: 'Sans', weights },
  { name: 'JetBrains Mono', kind: 'Mono', weights: weights.slice(0, 8) },
  { name: 'IBM Plex Sans', kind: 'Sans', weights: weights.slice(0, 7) },
  { name: 'DM Sans', kind: 'Sans', weights },
  { name: 'Source Serif 4', kind: 'Serif', weights: weights.slice(1) },
  { name: 'Fraunces', kind: 'Serif', weights: weights.slice(0, 6) },
  { name: 'Geist Mono', kind: 'Mono', weights },
]

const standardCategories: readonly TypeCategory[] = [
  { id: 'display', name: 'Display', role: 'Primary' },
  { id: 'heading', name: 'Heading', role: 'Primary' },
  { id: 'body', name: 'Body', role: 'Secondary' },
  { id: 'label', name: 'Label', role: 'Secondary' },
  { id: 'overline', name: 'Overline', role: 'Secondary' },
  { id: 'code', name: 'Code', role: 'Mono' },
  { id: 'caption', name: 'Caption', role: 'Secondary' },
]

export function fontStack(family: TypographyFamily | undefined) {
  if (!family) return undefined
  const fallback = family.fallback || (family.kind === 'Mono' ? 'monospace' : family.kind === 'Serif' ? 'serif' : 'system-ui, sans-serif')
  return JSON.stringify(family.name) + ', ' + fallback
}

function inferCategory(token: string, categories: readonly TypeCategory[]) {
  const group = foundationTokenGroup('typography', token)
  if (group) {
    const name = foundationGroupLabel(group)
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || group.toLowerCase()
    return categories.find(category => category.id === id) ?? standardCategories.find(category => category.id === id) ??
      { id, name, role: 'Secondary' as const }
  }
  const parts = token.toLowerCase().split(/[^a-z0-9]+/)
  return standardCategories.find(category => parts.includes(category.id)) ??
    (parts.some(part => /^h[1-6]$/.test(part)) ? standardCategories[1]! : standardCategories[2]!)
}

function familyName(stack: string | undefined) {
  return stack?.split(',')[0]?.trim().replace(/^['"]|['"]$/g, '')
}

export function openTypography(styles: TypographyDesign['styles'] = {}, saved?: TypographySettings): TypographyDesign {
  const families = new Map(saved?.families.map(family => [family.name, family]))
  const roles = { ...saved?.roles }
  const styleSettings: TypographySettings['styleSettings'] = {}
  const categories = [...(saved?.categories ?? standardCategories)]
  for (const [id, style] of Object.entries(styles)) {
    const metadata = saved?.styleSettings[id]
    const category = categories.find(category => category.id === metadata?.category) ?? inferCategory(id, categories)
    if (!categories.includes(category)) categories.push(category)
    const importedFamily = familyName(style.fontFamily)
    if (importedFamily && !families.has(importedFamily)) {
      const definition = fontLibrary.find(family => family.name === importedFamily)
      const fallback = style.fontFamily?.split(',').slice(1).join(',').trim()
      families.set(importedFamily, { ...(definition ?? { name: importedFamily, kind: /mono/i.test(importedFamily) ? 'Mono' : 'Sans', weights: [] }),
        ...(fallback ? { fallback } : {}) })
    }
    if (importedFamily && !roles[category.role] && !metadata) roles[category.role] = importedFamily
    const resolved = metadata?.family ?? roles[category.role]
    styleSettings[id] = { ...metadata, category: category.id,
      ...(importedFamily && importedFamily !== resolved ? { family: importedFamily } : {}) }
  }
  const firstFamily = families.keys().next().value
  if (!roles.Primary && firstFamily && !saved) roles.Primary = firstFamily
  return { styles, settings: { families: [...families.values()], roles, categories, styleSettings, documentation: saved?.documentation ?? {} } }
}

export function typeCategory(design: TypographyDesign, id: string) {
  const { categories, styleSettings } = design.settings
  return categories.find(category => category.id === styleSettings[id]?.category) ?? inferCategory(id, categories)
}

export function typeFamily(design: TypographyDesign, id: string) {
  const name = design.settings.styleSettings[id]?.family ?? design.settings.roles[typeCategory(design, id).role]
  return design.settings.families.find(family => family.name === name)
}

export function typeStyleName(design: TypographyDesign | undefined, id: string) {
  const name = design?.settings.styleSettings[id]?.name ?? id.split(/[./]/).at(-1) ?? id
  return name.replace(/^[a-z]/, letter => letter.toUpperCase())
}

export function typeStyleOptionLabel(design: TypographyDesign | undefined, id: string) {
  const group = design ? typeCategory(design, id) : inferCategory(id, standardCategories)
  return `${group.name} / ${typeStyleName(design, id)}`
}

export function flattenTypography(design: TypographyDesign) {
  return Object.fromEntries(Object.entries(design.styles).map(([id, style]) => {
    const fontFamily = fontStack(typeFamily(design, id))
    return [id, { ...style, ...(fontFamily && { fontFamily }) }]
  }))
}

export function typographyCssStyle(design: TypographyDesign, id: string) {
  const style = design.styles[id]
  if (!style) return undefined
  const meta = design.settings.styleSettings[id]
  return {
    fontFamily: fontStack(typeFamily(design, id)), fontSize: style.fontSize, fontWeight: style.fontWeight, fontStyle: style.fontStyle,
    letterSpacing: meta?.trackingUnit && style.letterSpacing !== undefined ? style.letterSpacing / 100 + 'em' : style.letterSpacing,
    lineHeight: style.lineHeightUnit === 'px' && style.lineHeight !== undefined ? style.lineHeight + 'px' : style.lineHeight,
  }
}

export function typographyReactSource(design: TypographyDesign) {
  const styles: Record<string, NonNullable<ReturnType<typeof typographyCssStyle>>> = {}
  const paragraphGaps: Record<string, number> = {}
  for (const id of Object.keys(design.styles)) {
    const path = foundationTokenLabel('typography', id)
    const canonical = 'typography.' + path.replaceAll('/', '.')
    if (id !== canonical && Object.hasOwn(design.styles, canonical)) continue
    const token = 'typography/' + path
    const style = typographyCssStyle(design, id)
    if (!style) continue
    styles[token] = style
    const gap = design.settings.styleSettings[id]?.paragraphGap
    if (gap !== undefined) paragraphGaps[token] = gap
  }
  const example = Object.keys(styles)[0]
  return [
    "import type { CSSProperties } from 'react'",
    '',
    '// Load the named font families and weights in your app.',
    ...(example ? [`// Example: <span style={typographyStyles[${JSON.stringify(example)}]}>Text</span>`] : []),
    'export const typographyStyles = ' + JSON.stringify(styles, null, 2) + ' as const satisfies Record<string, CSSProperties>',
    '',
    '// Optional paragraph spacing in pixels, for use between paragraphs.',
    'export const typographyParagraphGaps = ' + JSON.stringify(paragraphGaps, null, 2) + ' as const',
    '',
  ].join('\n')
}

export function typeStyleIds(design: TypographyDesign, category: TypeCategory) {
  return Object.keys(design.styles).filter(id => typeCategory(design, id).id === category.id)
    .sort((left, right) => (design.styles[left]?.fontSize ?? Infinity) - (design.styles[right]?.fontSize ?? Infinity))
}

export function typographyLineRatio(style: TypographyToken) {
  if (style.lineHeight === undefined) return undefined
  return style.lineHeightUnit === 'px' ? style.fontSize ? style.lineHeight / style.fontSize : undefined : style.lineHeight
}

export function missingTypographyRoles(design: TypographyDesign) {
  const roles = new Set(Object.keys(design.styles).filter(id => !design.settings.styleSettings[id]?.family)
    .map(id => typeCategory(design, id).role))
  if (design.settings.families.length || Object.keys(design.styles).length) roles.add('Primary')
  return [...roles].filter(role => !design.settings.families.some(family => family.name === design.settings.roles[role]))
}

export function replaceTypographyFamily(design: TypographyDesign, name: string, replacement?: TypographyFamily): TypographyDesign {
  const { settings } = design
  const families = settings.families.filter(family => family.name !== name)
  if (replacement && !families.some(family => family.name === replacement.name)) families.push(replacement)
  const roles = { ...settings.roles }
  for (const role of typographyRoles) if (roles[role] === name) {
    if (replacement) roles[role] = replacement.name
    else delete roles[role]
  }
  const styles = { ...design.styles }, styleSettings = { ...settings.styleSettings }
  for (const [id, style] of Object.entries(styles)) {
    if (typeFamily(design, id)?.name !== name) continue
    const metadata = { category: typeCategory(design, id).id, ...styleSettings[id] }
    if (metadata.family === name && replacement) metadata.family = replacement.name
    const weight = style.fontWeight
    if (replacement?.weights.length && weight !== undefined && !replacement.weights.includes(weight)) {
      const nearest = [...replacement.weights].sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight))[0]!
      styles[id] = { ...style, fontWeight: nearest }
      metadata.previousWeight = weight
    }
    styleSettings[id] = metadata
  }
  return { styles, settings: { ...settings, families, roles, styleSettings } }
}

export function reconcileTypographyWeights(before: TypographyDesign, after: TypographyDesign): TypographyDesign {
  const styles = { ...after.styles }, styleSettings = { ...after.settings.styleSettings }
  for (const [id, style] of Object.entries(styles)) {
    const family = typeFamily(after, id), weight = style.fontWeight
    if (!family?.weights.length || family.name === typeFamily(before, id)?.name || weight === undefined ||
      family.weights.includes(weight)) continue
    const nearest = [...family.weights].sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight))[0]!
    styles[id] = { ...style, fontWeight: nearest }
    styleSettings[id] = { category: typeCategory(after, id).id, ...styleSettings[id], previousWeight: weight }
  }
  return { ...after, styles, settings: { ...after.settings, styleSettings } }
}

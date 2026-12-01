import { colourTokenPath, primitiveShadeParts, type SemanticBindings } from './colours.ts'
import { resolveToken, type ColourToken, type Foundations, type PropertyValue } from './foundations.ts'
import type { ComponentVersion } from './project.ts'
import type { ComponentPart } from './component-editor.ts'

export type ButtonColourRole = 'background' | 'label' | 'outline' | 'focus'
const roles: Record<ButtonColourRole, readonly string[]> = {
  background: ['bg', 'background', 'surface', 'fill'],
  label: ['text', 'label', 'fg', 'foreground'],
  outline: ['outline', 'border', 'stroke'],
  focus: ['focus', 'focus-ring', 'focus-indicator'],
}

export function buttonColourOptions(foundations: Foundations, bindings: SemanticBindings, role: ButtonColourRole) {
  const colours = Object.entries(foundations.colours).filter((entry): entry is [ColourToken, string] => entry[1] !== undefined)
  const semantic = ([id]: [ColourToken, string]) => !primitiveShadeParts(id) || Object.hasOwn(bindings, id)
  const matching = colours.filter(entry => {
    if (!semantic(entry)) return false
    const path = colourTokenPath(entry[0]).toLowerCase().split('/')
    if (path[0] === 'border' && roles.focus.includes(path[1] ?? '')) return role === 'focus'
    if (path[0] === 'action' && role === 'background') {
      return ![...roles.label, ...roles.outline, ...roles.focus, 'icon'].includes(path[1] ?? '')
    }
    return roles[role].includes(path[0] ?? '') || (path[0] === 'action' && roles[role].includes(path[1] ?? ''))
  })
  return matching.length ? matching : colours.filter(entry => !semantic(entry))
}

export function isButtonContract(version: ComponentVersion) {
  return version.editor ? version.editor.type === 'Button' : version.structure.element === 'button' &&
    Boolean(version.structure.content || version.structure.styles.backgroundColor)
}

export function buttonFields(version: ComponentVersion) {
  const { styles, content } = version.structure
  return {
    fill: styles.backgroundColor ?? 'fill', label: content ?? 'label', ink: styles.color ?? 'text',
    padding: styles.padding ?? styles.paddingInline ?? 'padding', radius: styles.borderRadius ?? 'radius',
    outline: styles.borderColor ?? 'border', focus: styles.outlineColor ?? 'focus', shadow: styles.boxShadow ?? 'shadow',
    outlineWidth: styles.borderWidth ?? 'outlineWidth', focusWidth: styles.outlineWidth ?? 'focusWidth',
    focusOffset: styles.outlineOffset ?? 'focusOffset', iconGap: styles.gap ?? 'iconGap', typeStyle: 'typeStyle',
  }
}

export function buttonParts(version: ComponentVersion, previous: readonly ComponentPart[] = []): ComponentPart[] {
  const keys = buttonFields(version)
  const styles = version.structure.styles
  const shared = [keys.padding, keys.radius, styles.paddingBlock].filter((key): key is string => Boolean(key))
  const parts: ComponentPart[] = [
    { id: 'container', label: 'Background fill', required: true, properties: [keys.fill, ...shared, keys.shadow,
      ...[styles.minHeight ?? styles.height].filter((key): key is string => Boolean(key))] },
    { id: 'label', label: 'Label', required: true, properties: [keys.label, keys.ink, keys.typeStyle,
      ...[styles.fontSize, styles.fontWeight].filter((key): key is string => Boolean(key))] },
    { id: 'icon', label: 'Icon', properties: ['showIcon', 'icon', 'iconColour', keys.iconGap] },
    { id: 'outline', label: 'Outline', properties: [keys.outline, keys.outlineWidth, ...shared] },
    { id: 'focus', label: 'Focus indicator', required: true, properties: [keys.focus, keys.focusWidth, keys.focusOffset] },
  ]
  return [...parts.map(part => {
    const prior = previous.find(item => item.id === part.id)
    const custom = prior?.properties.filter(key => version.editor?.custom?.some(item => item.name === key)) ?? []
    return prior ? { ...prior, ...part, properties: [...new Set([...part.properties, ...custom])] } : part
  }), ...previous.filter(part => part.id !== 'effect' && !parts.some(item => item.id === part.id))]
}

export function buttonBindingRule(version: ComponentVersion, property: string): { kind: PropertyValue['kind']; role?: ButtonColourRole; label: string } | undefined {
  const key = buttonFields(version)
  if (property === key.fill) return { kind: 'colours', role: 'background', label: 'Fill colour' }
  if (property === key.ink) return { kind: 'colours', role: 'label', label: 'Label colour' }
  if (property === key.outline) return { kind: 'colours', role: 'outline', label: 'Outline colour' }
  if (property === key.focus) return { kind: 'colours', role: 'focus', label: 'Focus colour' }
  if (property === key.label) return { kind: 'text', label: 'Label text' }
  if (property === key.typeStyle) return { kind: 'typography', label: 'Type style' }
  if (property === key.shadow) return { kind: 'elevation', label: 'Elevation' }
  if (property === key.iconGap) return { kind: 'spacing', label: 'Icon spacing' }
  if (property === key.padding || property === version.structure.styles.paddingBlock) return { kind: 'spacing', label: 'Padding' }
  if (property === key.radius) return { kind: 'radii', label: 'Radius' }
  if (property === key.outlineWidth) return { kind: 'text', label: 'Outline width' }
  if (property === key.focusWidth) return { kind: 'text', label: 'Focus width' }
  if (property === key.focusOffset) return { kind: 'text', label: 'Focus offset' }
}

export function buttonPartEnabled(version: ComponentVersion, id: string) {
  return version.editor?.parts.find(part => part.id === id)?.status !== 'na'
}

export function buttonBindingEnabled(version: ComponentVersion, key: string) {
  const owners = buttonParts(version, version.editor?.parts).filter(part => part.properties.includes(key))
  return !owners.length || owners.some(part => part.status !== 'na')
}

const fontFields = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing'] as const
export type ButtonFocus = { colour: string; width: number; offset: number }
type StyleValues = Record<string, string | number | undefined>
export function buttonPresentation(version: ComponentVersion, values: Readonly<StyleValues>, foundations: Foundations, base: StyleValues) {
  const key = buttonFields(version)
  const styles = { ...base }
  if (!buttonPartEnabled(version, 'container')) {
    styles.backgroundColor = 'transparent'
    delete styles.boxShadow
  } else {
    styles.backgroundColor = styles.backgroundColor || values[key.fill] || 'ButtonFace'
    if (styles.boxShadow === undefined && values[key.shadow]) styles.boxShadow = values[key.shadow]
  }
  if (buttonPartEnabled(version, 'container') || buttonPartEnabled(version, 'outline')) {
    if (!version.structure.styles.padding && !version.structure.styles.paddingInline) styles.paddingInline = values[key.padding]
    styles.borderRadius = values[key.radius]
  } else {
    styles.padding = 0
    delete styles.paddingInline
    delete styles.paddingBlock
    styles.borderRadius = 0
  }
  if (buttonPartEnabled(version, 'label')) {
    styles.color = values[key.ink] || 'ButtonText'
    const style = version.properties[key.typeStyle]
    if (style?.kind === 'typography' && values[key.typeStyle] !== undefined) {
      const typography = resolveToken(foundations.typography ?? {}, style.token)
      for (const field of fontFields) {
        if (typography[field] !== undefined) styles[field] = field === 'lineHeight' && typography.lineHeightUnit === 'px'
          ? typography.lineHeight + 'px' : typography[field]
      }
    }
  } else for (const field of ['color', ...fontFields]) delete styles[field]
  const measure = (field: string, fallback: number) => {
    const value = Number.parseFloat(String(values[field] ?? ''))
    return Number.isFinite(value) ? value : fallback
  }
  if (buttonPartEnabled(version, 'outline') && values[key.outline]) {
    styles.boxShadow = [`inset 0 0 0 ${Math.max(0, measure(key.outlineWidth, 1))}px ${values[key.outline]}`, styles.boxShadow].filter(Boolean).join(', ')
  }
  styles.border = 0
  for (const field of ['borderColor', 'borderWidth', 'outlineColor', 'outlineWidth', 'outlineOffset']) delete styles[field]
  const showIcon = buttonPartEnabled(version, 'icon') && values.showIcon === 'true'
  if (showIcon) styles.gap = values[key.iconGap] === '' ? 8 : values[key.iconGap] ?? 8
  else delete styles.gap
  const focus: ButtonFocus | undefined = buttonPartEnabled(version, 'focus') ? {
    colour: String(values[key.focus] ?? 'currentColor'), width: Math.max(1, measure(key.focusWidth, 2)), offset: measure(key.focusOffset, 0),
  } : undefined
  return { styles, focus, showIcon }
}

import type { ResolvedComposition } from './composition.ts'

type Element = Extract<ResolvedComposition, { kind: 'component' }>['element']
type CssExportState = { name: string; features: string[]; element: Element }
export type CssExportCombination = { variant: string; size: string; states: CssExportState[] }

export function cssComponentReactSource(name: string, entityId: string, light: CssExportCombination[], dark: CssExportCombination[],
  defaults: { variant: string; size: string }, embedIcon: boolean) {
  const variants = [...new Set(light.map(combination => combination.variant))]
  const sizes = [...new Set(light.map(combination => combination.size))]
  const serialize = (combinations: CssExportCombination[]) => JSON.stringify(combinations.map(({ states, ...axes }) => ({
    ...axes,
    designs: states.map(({ name, features, element }) => ({
      name, features, ...element,
      ...(element.icon && !embedIcon ? { icon: { ...element.icon, src: undefined } } : {}),
    })),
  })), null, 2)
  return `import { createElement, useState, type CSSProperties, type HTMLAttributes } from 'react'

type StyleValue = string | number
type Design = {
  name: string
  features: string[]
  element: 'button' | 'span'
  styles: Record<string, StyleValue>
  content?: string
  accessibleName?: string
  focus?: { colour: string; width: number; offset: number }
  icon?: { src?: string; position: 'Leading' | 'Trailing' | 'Both'; size: number; label?: string; colour?: string }
}

const variants = ${JSON.stringify(variants)} as const
const sizes = ${JSON.stringify(sizes)} as const
type Variant = typeof variants[number]
type Size = typeof sizes[number]
type Combination = { variant: Variant; size: Size; designs: readonly Design[] }

const light: readonly Combination[] = ${serialize(light)}
const dark: readonly Combination[] = ${dark === light ? 'light' : serialize(dark)}

export type Props = {
  mode?: 'light' | 'dark'
  variant?: Variant
  size?: Size
  disabled?: boolean
  label?: string
  state?: string
  iconSrc?: string
  onAction?: (entityId: string) => void
}

function Control({ designs, disabled, label, state, iconSrc, onAction }: Props & { designs: readonly Design[] }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [focusVisible, setFocusVisible] = useState(false)
  const [pressed, setPressed] = useState(false)
  const base = designs.find(design => design.features.includes('default')) ?? designs[0]!
  const forced = designs.find(design => design.name === state)
  const inactive = Boolean(disabled || forced?.features.includes('disabled'))
  const interaction = ['hover', 'focus', 'focus visible', 'pressed']
  const features = new Set([hovered && 'hover', focused && 'focus', focusVisible && 'focus visible', pressed && 'pressed'])
  const matching = inactive ? designs.filter(design => design.features.includes('disabled'))
    : forced ? [forced] : designs.filter(design => design.features.every(feature => features.has(feature)))
      .sort((a, b) => a.features.length - b.features.length ||
        interaction.indexOf(a.features.at(-1)!) - interaction.indexOf(b.features.at(-1)!))
  const current = matching.at(-1) ?? base
  const styles: Record<string, StyleValue | undefined> = { ...base.styles }
  for (const design of matching) {
    for (const property of new Set([...Object.keys(base.styles), ...Object.keys(design.styles)])) {
      if (base.styles[property] !== design.styles[property]) styles[property] = design.styles[property]
    }
  }
  const focusDesign = [...matching].reverse().find(design =>
    design.features.includes('focus') || design.features.includes('focus visible'))
  const ring = focusDesign ? focusDesign.focus : current.focus
  const showRing = !inactive && (focusVisible || focusDesign)
  if (ring && showRing && !styles.outline) {
    styles.outline = ring.width + 'px solid ' + ring.colour
    styles.outlineOffset = ring.offset + 'px'
  }

  const button = current.element === 'button'
  const canFocus = designs.some(design => design.features.some(feature => feature === 'focus' || feature === 'focus visible'))
  const events: HTMLAttributes<HTMLElement> = inactive ? {} : {
    onPointerEnter: event => { if (event.pointerType !== 'touch') setHovered(true) },
    onPointerLeave: () => { setHovered(false); setPressed(false) },
    onPointerDown: event => { if (event.button === 0) setPressed(true) },
    onPointerUp: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
    onFocus: event => { setFocused(true); setFocusVisible(event.currentTarget.matches(':focus-visible')) },
    onBlur: () => { setFocused(false); setFocusVisible(false); setPressed(false) },
    onKeyDown: event => {
      setFocusVisible(event.currentTarget.matches(':focus-visible'))
      if (button && (event.key === ' ' || event.key === 'Enter')) setPressed(true)
    },
    onKeyUp: () => setPressed(false),
  }
  const icon = current.icon
  const src = iconSrc ?? icon?.src
  const graphic = icon && src ? createElement('span', { 'aria-hidden': true, style: {
    display: 'inline-block', width: icon.size, height: icon.size, background: icon.colour ?? 'currentColor',
    mask: 'url(' + JSON.stringify(src) + ') center / contain no-repeat',
  } }) : null
  const content = label ?? current.content
  return createElement(current.element, {
    ...events,
    ...(button ? { type: 'button', disabled: inactive, onClick: inactive ? undefined : () => onAction?.(${JSON.stringify(entityId)}) }
      : { 'aria-disabled': inactive || undefined, tabIndex: !inactive && canFocus ? 0 : undefined }),
    'aria-label': content?.trim() ? undefined : current.accessibleName || icon?.label,
    style: { ...(graphic ? { display: 'inline-flex', gap: 8, alignItems: 'center' } : {}), ...styles } as CSSProperties,
  }, icon?.position !== 'Trailing' && graphic, content, icon?.position !== 'Leading' && graphic)
}

export default function ${name}({ variant = ${JSON.stringify(defaults.variant)}, size = ${JSON.stringify(defaults.size)}, ...props }: Props) {
  const combinations = props.mode === 'dark' ? dark : light
  const { designs } = combinations.find(combination => combination.variant === variant && combination.size === size) ?? combinations[0]!
  const inactive = Boolean(props.disabled || designs.find(design => design.name === props.state)?.features.includes('disabled'))
  return createElement(Control, { ...props, designs, key: inactive ? 'disabled' : 'enabled' })
}
`
}

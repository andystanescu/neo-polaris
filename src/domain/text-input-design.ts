import type { Foundations, PropertyValue, TypographyToken } from './foundations.ts'
import type { ComponentVersion } from './project.ts'
import { publishedBinding, publishedDimension, textBinding as text } from './published-bindings.ts'

export const figmaTextInputId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-7-205'
export const figmaPasswordInputId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-255-39966'
export const figmaSearchFieldId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-17-384'
export const figmaTextareaId = 'figma-6eQHhPZIzeMDLg1kzTbUL4-17-346'
export const textInputStates = ['Default', 'Hover', 'Focus', 'Filled', 'Error', 'Disabled'] as const
export const passwordInputStates = ['Default', 'Hover', 'Focus', 'Filled', 'Revealed', 'Error', 'Disabled'] as const
export const searchFieldStates = ['Default', 'Hover', 'Focus', 'Filled', 'Disabled'] as const
export const inputStates = { text: textInputStates, textarea: ['Default', 'Focus', 'Error', 'Disabled'], password: passwordInputStates,
  search: searchFieldStates, number: textInputStates, colour: textInputStates } as const
export type InputFormat = keyof typeof inputStates
export const inputBehaviourPart = 'input-behaviour'
export const inputOptions = {
  required: { label: 'Required', fallback: 'false', toggle: true },
  readOnly: { label: 'Read-only', fallback: 'false', toggle: true },
  maxLength: { label: 'Character limit', fallback: '', number: true },
  autocomplete: { label: 'Autocomplete purpose', fallback: '', choices: {
    '': 'Browser default', off: 'Off', name: 'Full name', email: 'Email', username: 'Username', tel: 'Telephone',
    'street-address': 'Street address', 'current-password': 'Current password', 'new-password': 'New password',
  } },
  keyboard: { label: 'Keyboard type', fallback: 'text', choices: { text: 'Text', email: 'Email', numeric: 'Numeric',
    decimal: 'Decimal', tel: 'Telephone', url: 'URL', search: 'Search' } },
  showVisibilityToggle: { label: 'Show visibility toggle', fallback: 'true', toggle: true },
  startMasked: { label: 'Start masked', fallback: 'true', toggle: true },
  growth: { label: 'Growth behavior', fallback: 'resize', choices: { fixed: 'Fixed', resize: 'Resize vertically', auto: 'Auto-grow' } },
  minRows: { label: 'Minimum rows', fallback: '3', number: true },
  maxRows: { label: 'Maximum rows', fallback: '8', number: true },
  showCounter: { label: 'Show character counter', fallback: 'true', toggle: true },
  showClear: { label: 'Show clear button', fallback: 'true', toggle: true },
  shortcut: { label: 'Focus shortcut', fallback: 'Mod+K' },
} as const
export type InputOption = keyof typeof inputOptions
export type InputContractProperty = InputOption | 'inputFormat'

export function inputOptionKeys(format: InputFormat): InputOption[] {
  const variant: Record<InputFormat, InputOption[]> = {
    text: ['autocomplete', 'keyboard'], textarea: ['growth', 'minRows', 'maxRows', 'showCounter'],
    password: ['showVisibilityToggle', 'startMasked', 'autocomplete'], search: ['showClear', 'shortcut'],
    number: ['autocomplete'], colour: [],
  }
  return ['required', 'readOnly', 'maxLength', ...variant[format]]
}

export function inputOptionValue(key: InputOption, value: string | number | undefined, format: InputFormat): string {
  return String(value ?? (key === 'autocomplete' && format === 'password' ? 'current-password' : inputOptions[key].fallback))
}

const shortcutModifiers = ['Mod', 'Control', 'Alt', 'Shift', 'Meta']

export function parseInputShortcut(value: string) {
  const parts = value.split('+').map(part => part.trim())
  const key = parts.pop()?.toUpperCase() ?? ''
  if (!/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(key) || !parts.length ||
    new Set(parts).size !== parts.length || parts.some(part => !shortcutModifiers.includes(part)) ||
    (parts.includes('Mod') && (parts.includes('Control') || parts.includes('Meta'))) ||
    !parts.some(part => part !== 'Shift')) return
  const modifiers = shortcutModifiers.filter(part => parts.includes(part))
  const chord = (mac: boolean) => {
    const resolved = modifiers.map(modifier => modifier === 'Mod' ? mac ? 'Meta' : 'Control' : modifier)
    return [...shortcutModifiers.filter(modifier => resolved.includes(modifier)), key].join('+')
  }
  return { mac: chord(true), other: chord(false), value: [...modifiers, key].join('+') }
}

export function keyboardEventShortcut(event: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'key'>) {
  return [event.ctrlKey && 'Control', event.altKey && 'Alt', event.shiftKey && 'Shift', event.metaKey && 'Meta', event.key.toUpperCase()]
    .filter(Boolean).join('+')
}

export function shortcutHint(chord: string, mac: boolean) {
  return mac ? chord.replaceAll('Control+', '⌃').replaceAll('Alt+', '⌥').replaceAll('Shift+', '⇧').replaceAll('Meta+', '⌘')
    : chord.replaceAll('Control', 'Ctrl').replaceAll('Meta', 'Win').replaceAll('+', ' ')
}
export const inputVariants = { Text: 'text', Textarea: 'textarea', Password: 'password', Search: 'search' } as const
export const inputFormatChoices = { ...inputVariants, Numeric: 'number', Colour: 'colour' } as const
export const inputVariantSources = { Text: figmaTextInputId, Textarea: figmaTextareaId, Password: figmaPasswordInputId, Search: figmaSearchFieldId } as const

export function legacyInputVariant(entityId: string) {
  return (['Textarea', 'Password', 'Search'] as const).find(variant => inputVariantSources[variant] === entityId)
}

export function figmaInputVersion(entityId: string, foundations: Foundations) {
  if (entityId === figmaTextInputId) return makeTextInputVersion(entityId, 'Component name', foundations)
  if (entityId === figmaPasswordInputId) return makeTextInputVersion(entityId, 'Password', foundations, 'password')
  if (entityId === figmaSearchFieldId) return makeTextInputVersion(entityId, 'Search', foundations, 'search')
  if (entityId === figmaTextareaId) return makeTextInputVersion(entityId, 'Change rationale', foundations, 'textarea')
}

const colours = {
  surface: ['bg/surface', '#ffffff'], disabledSurface: ['bg/disabled', '#ebe4d8'], hoverSurface: ['bg/hover', '#f5f0e8'],
  ink: ['text/primary', '#14213a'], mutedInk: ['text/secondary', '#5b6880'], disabledInk: ['text/disabled', '#8e8473'],
  errorInk: ['text/danger', '#a51d22'], border: ['border/control', '#7a879f'], hoverBorder: ['border/strong', '#45526b'],
  disabledBorder: ['border/subtle', '#ebe4d8'], focusBorder: ['border/focus', '#2b8ca3'], errorBorder: ['border/danger', '#c8282e'],
} as const

export function textInputFormat(version: ComponentVersion): InputFormat {
  const value = version.properties.inputFormat
  return value?.kind === 'text' && Object.hasOwn(inputStates, value.value) ? value.value as InputFormat : 'text'
}

export function makeTextInputVersion(entityId: string, label: string, foundations: Foundations, format: InputFormat = 'text'): ComponentVersion {
  const password = format === 'password'
  const search = format === 'search'
  const multiline = format === 'textarea'
  const properties: Record<string, PropertyValue> = Object.fromEntries(Object.entries(colours).map(([key, [path, fallback]]) =>
    [key, publishedBinding(foundations, 'colours', [path]) ?? text(fallback)]))
  for (const [key, path] of [['labelType', 'label/medium'], ['valueType', 'body/medium'], ['helperType', 'body/small']] as const) {
    const binding = publishedBinding(foundations, 'typography', [path])
    if (binding) properties[key] = binding
  }
  if (search) {
    properties.shortcutSurface = publishedBinding(foundations, 'colours', ['bg/subtle']) ?? text('#f5f0e8')
    properties.shortcutBorder = publishedBinding(foundations, 'colours', ['border/default']) ?? text('#dcd3c4')
  }
  return {
    id: '', entityId, kind: 'component', number: '1.0',
    contract: { purpose: 'input', intendedUse: search ? 'Enter a search query.' : multiline ? 'Enter multiple lines of text.' : 'Enter a single line of text.',
      behaviour: [search ? 'Clear search or press Escape to clear the query.' : 'Password format adds a control that reveals or hides the value.'],
      accessibility: [search ? 'Provide an accessible name for the search input.' : 'Use a visible label and associate instructions or error text with the field.'] },
    properties: { ...properties, inputFormat: text(format), label: text(label),
      placeholder: text(search ? 'Search components, tokens…' : password ? 'Enter your password' : multiline ? 'Explain why this change is needed…'
        : format === 'number' ? 'e.g. 24' : format === 'colour' ? '#14506A' : 'e.g. Primary button'),
      example: text(search ? 'button' : password ? '' : multiline ? 'Raises hover contrast so the state is visible on sand backgrounds.'
        : format === 'number' ? '24' : format === 'colour' ? '#14506A' : 'e.g. Primary button'),
      helper: text(search ? '' : password ? 'Case-sensitive.' : multiline ? 'Shown to reviewers with your contribution.' : 'Shown in the library and generated code.'),
      error: text(password ? 'Enter your password.' : multiline ? 'Add a rationale before submitting.' : 'Shown in the library and generated code.'), showHelper: text('true'),
      height: multiline ? text('112px') : publishedDimension(foundations, 'sizes', ['control/m', 'control/medium'], 44),
      ...(multiline ? { showCounter: text('true'), maxLength: text('280') } : {}),
      radius: search ? publishedDimension(foundations, 'radii', ['full'], 999) : publishedDimension(foundations, 'radii', ['md', 'medium'], 10),
      padding: search ? publishedDimension(foundations, 'spacing', ['lg', 'large'], 16) : publishedDimension(foundations, 'spacing', ['md', 'medium'], 12),
      gap: publishedDimension(foundations, 'spacing', ['xs', 'extra-small'], 4),
    },
    structure: { element: 'span', presentation: 'text-input', content: 'label',
      styles: { minHeight: 'height', paddingInline: 'padding', borderRadius: 'radius', gap: 'gap' } },
    editor: { type: 'Text Input', variants: ['Default'], sizes: ['M'], states: inputStates[format], cells: {},
      parts: [
        { id: 'label', label: 'Label', required: true, properties: ['label', 'labelType'] },
        { id: 'container', label: 'Field', properties: ['placeholder', 'example', 'valueType', 'height', 'radius', 'padding', 'gap', ...(multiline ? ['showCounter', 'maxLength'] : [])] },
        { id: 'helper', label: 'Helper and error', properties: ['helper', 'showHelper', 'error', 'helperType'] },
        { id: 'ink', label: 'Colours', properties: [...Object.keys(colours), ...(search ? ['shortcutSurface', 'shortcutBorder'] : [])] },
      ], custom: [{ name: 'showHelper', kind: 'boolean' }, ...(multiline ? [{ name: 'showCounter', kind: 'boolean' as const }] : [])] },
  }
}

function typography(token: TypographyToken | undefined, fallback: Record<string, string | number>) {
  if (!token) return fallback
  const { lineHeightUnit, lineHeight, ...style } = token
  return { ...fallback, ...style, ...(lineHeight === undefined ? {} : { lineHeight: lineHeightUnit === 'px' ? `${lineHeight}px` : lineHeight }) }
}

export function textInputPresentation(version: ComponentVersion, foundations: Foundations,
  values: Readonly<Partial<Record<string, string | number>>>) {
  const style: Record<string, string | number> = {}
  for (const key of [...Object.keys(colours), 'shortcutSurface', 'shortcutBorder']) {
    const value = values[key]
    if (value !== undefined) style[`--text-input-${key}`] = value
  }
  for (const key of ['height', 'radius', 'padding', 'gap']) {
    const value = values[key]
    if (value !== undefined) style[`--text-input-${key}`] = typeof value === 'number' ? `${value}px` : value
  }
  const type = (key: string, fallback: Record<string, string | number>) => {
    const property = version.properties[key]
    return typography(property?.kind === 'typography' ? foundations.typography?.[property.token] : undefined, fallback)
  }
  const format = textInputFormat(version)
  const password = format === 'password'
  const search = format === 'search'
  const maxLength = Number(values.maxLength)
  const option = (key: InputOption) => inputOptionValue(key, values[key], format)
  const enabled = (key: InputOption) => option(key) === 'true'
  const rows = (key: 'minRows' | 'maxRows') => {
    const value = Number(option(key))
    return Number.isSafeInteger(value) && value > 0 ? value : Number(inputOptions[key].fallback)
  }
  const minRows = rows('minRows')
  const maxRows = Math.max(minRows, rows('maxRows'))
  const growth = option('growth')
  const keyboard = option('keyboard')
  const shortcut = search && parseInputShortcut(option('shortcut'))
  const behaviour = { required: enabled('required'), readOnly: enabled('readOnly'), startMasked: enabled('startMasked'),
    showVisibilityToggle: enabled('showVisibilityToggle'), showClear: enabled('showClear'), minRows, maxRows,
    growth: growth === 'auto' || growth === 'fixed' ? growth : 'resize' as const,
    autoComplete: option('autocomplete'),
    inputMode: (format === 'number' ? 'decimal' : keyboard in inputOptions.keyboard.choices ? keyboard : 'text') as keyof typeof inputOptions.keyboard.choices,
    shortcut: shortcut ? { mac: shortcut.mac, other: shortcut.other } : undefined }
  const pattern = format === 'colour' ? '#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{4}|[a-fA-F0-9]{6}|[a-fA-F0-9]{8})'
    : format === 'number' ? '[+\\-]?(?:[0-9]+(?:[.][0-9]+)?|[.][0-9]+)' : undefined
  return { password, search, multiline: format === 'textarea', showCounter: enabled('showCounter'), behaviour, pattern,
    maxLength: Number.isSafeInteger(maxLength) && maxLength > 0 ? maxLength : undefined,
    style, label: String(values.label || (search ? 'Search' : 'Text input')), placeholder: String(values.placeholder ?? ''),
    example: password ? '' : String(values.example ?? ''), state: String(values.inputState ?? 'default'),
    error: String(values.error || 'Check this value.'), helper: values.showHelper === 'true' &&
      !(search && values.helper === 'Shown in the library and generated code.') ? String(values.helper ?? '') : '',
    labelStyle: type('labelType', { fontSize: 14, fontWeight: 600, lineHeight: '20px' }),
    valueStyle: type('valueType', { fontSize: 14, fontWeight: 400, lineHeight: '20px' }),
    helperStyle: type('helperType', { fontSize: 12, fontWeight: 400, lineHeight: '16px' }),
  }
}

export type TextInputPresentation = ReturnType<typeof textInputPresentation>

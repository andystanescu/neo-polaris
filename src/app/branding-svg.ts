const svgNamespace = 'http://www.w3.org/2000/svg'
const paintProperties = ['fill', 'stroke', 'color', 'stop-color', 'flood-color', 'lighting-color']
const paintedShape = 'path,rect,circle,ellipse,polygon,polyline,text,tspan'

export function parseLogoSvg(source: string) {
  if (/<!doctype/i.test(source)) throw new Error('Save the SVG without a document type declaration.')
  const root = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement
  if (root.localName !== 'svg' || root.namespaceURI !== svgNamespace) throw new Error('Choose a valid SVG image.')
  if (root.querySelector('image,feImage')) throw new Error('The SVG contains an embedded image. Export the logo as vector shapes.')
  const externalUrl = /url\(\s*["']?\s*(?![#\s"'])/i
  if ([root, ...root.querySelectorAll('*')].some(node =>
    ['script', 'foreignObject', 'iframe', 'animate', 'set', 'animateTransform'].includes(node.localName) ||
    (node.localName === 'style' && (/@import/i.test(node.textContent) || externalUrl.test(node.textContent))) ||
    [...node.attributes].some(attribute => /^on/i.test(attribute.localName) ||
      externalUrl.test(attribute.value) || (attribute.localName === 'href' && !attribute.value.trim().startsWith('#'))))) {
    throw new Error('Export a static SVG with local vector shapes and references.')
  }
  for (const instruction of [...root.ownerDocument.childNodes].filter(node => node.nodeType === 7)) instruction.remove()
  return root
}

function svgBox(root: Element) {
  const box = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  if (box?.length === 4 && box.every(Number.isFinite) && box[2]! > 0 && box[3]! > 0) return box as [number, number, number, number]
  const readLength = (name: string) => /^[+]?[\d.]+(?:px)?$/i.test(root.getAttribute(name) ?? '') ? Number.parseFloat(root.getAttribute(name)!) : NaN
  const width = readLength('width'), height = readLength('height')
  return width > 0 && height > 0 ? [0, 0, width, height] as const : undefined
}

function visitPaints(root: Element, replace: (value: string) => string) {
  const stylesheetFills: string[] = []
  const stylesheetStops: string[] = []
  function declarations(style: CSSStyleDeclaration) {
    for (const property of paintProperties) {
      const value = style.getPropertyValue(property)
      if (!value) continue
      const next = replace(value)
      if (next !== value) style.setProperty(property, next, style.getPropertyPriority(property))
    }
  }
  function stylesheetRules(rules: CSSRuleList) {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        if (rule.style.getPropertyValue('fill')) stylesheetFills.push(rule.selectorText)
        if (rule.style.getPropertyValue('stop-color')) stylesheetStops.push(rule.selectorText)
        declarations(rule.style)
      }
      if (rule instanceof CSSGroupingRule) stylesheetRules(rule.cssRules)
    }
  }
  function matchesRule(node: Element, selectors: readonly string[]) {
    return selectors.some(selector => { try { return node.matches(selector) } catch { return false } })
  }
  for (const node of [root, ...root.querySelectorAll('*')]) {
    for (const property of paintProperties) {
      const value = node.getAttribute(property)
      if (value) {
        const next = replace(value)
        if (next !== value) node.setAttribute(property, next)
      }
    }
    if (node.hasAttribute('style')) {
      const inline = (node as SVGElement).style
      if (inline) declarations(inline)
    }
    if (node.localName === 'style') {
      const original = node.textContent
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(original)
      stylesheetRules(sheet.cssRules)
      node.textContent = [...sheet.cssRules].map(rule => rule.cssText).join('\n')
    }
  }
  const usesDefaultFill = [...root.querySelectorAll(paintedShape)].some(node => {
    for (let current: Element | null = node; current; current = current.parentElement) {
      if (current.hasAttribute('fill') || (current as SVGElement).style?.getPropertyValue('fill') ||
        matchesRule(current, stylesheetFills)) return false
    }
    return true
  })
  if (usesDefaultFill) {
    const fill = replace('#000000')
    if (fill !== '#000000') root.setAttribute('fill', fill)
  }
  for (const stop of root.querySelectorAll<SVGElement>('stop:not([stop-color])')) {
    if (stop.style?.getPropertyValue('stop-color') || matchesRule(stop, stylesheetStops)) continue
    const stopColor = replace('#000000')
    if (stopColor !== '#000000') stop.setAttribute('stop-color', stopColor)
  }
}

function paintVisitor(callback: (hex: string) => string | undefined) {
  const context = document.createElement('canvas').getContext('2d')!
  return (value: string) => {
    if (/^(none|currentcolor|inherit|transparent)$|url\(|var\(/i.test(value.trim())) return value
    context.fillStyle = '#010203'
    context.fillStyle = value.trim()
    if (context.fillStyle === '#010203') {
      context.fillStyle = '#040506'
      context.fillStyle = value.trim()
      if (context.fillStyle === '#040506') return value
    }
    const normalized = context.fillStyle
    if (/^#[\da-f]{6}$/i.test(normalized)) return callback(normalized.toUpperCase()) ?? value
    const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/i.exec(normalized)
    if (!rgba || Number(rgba[4]) === 0) return value
    const hex = '#' + rgba.slice(1, 4).map(channel => Number(channel).toString(16).padStart(2, '0')).join('').toUpperCase()
    const replacement = callback(hex)
    return replacement ? `color-mix(in srgb, ${replacement} ${Number(rgba[4]) * 100}%, transparent)` : value
  }
}

export function inspectLogoSvg(root: Element, bytes: number) {
  const paints: Record<string, number> = {}
  visitPaints(root, paintVisitor(hex => { paints[hex] = (paints[hex] ?? 0) + 1; return undefined }))
  const box = svgBox(root)
  const viewSpan = box ? Math.max(box[2], box[3]) : undefined
  const thinStroke = viewSpan !== undefined && [...root.querySelectorAll('[stroke], [stroke-width]')].some(node => {
    if (node.getAttribute('stroke') === 'none' || node.getAttribute('vector-effect') === 'non-scaling-stroke') return false
    const width = Number.parseFloat(node.getAttribute('stroke-width') ?? '1')
    return width > 0 && width * 16 / viewSpan < 1
  })
  return { bytes, paints, text: Boolean(root.querySelector('text')), thinStroke }
}

export function recolourLogoSvg(root: Element, colours: Readonly<Record<string, string>>) {
  visitPaints(root, paintVisitor(hex => colours[hex]))
  return new XMLSerializer().serializeToString(root)
}

export function squareLogoSvg(root: Element, width: number, height: number) {
  const [x, y, w, h] = svgBox(root) ?? [0, 0, width, height]
  const size = Math.max(w, h)
  root.setAttribute('viewBox', [x - (size - w) / 2, y - (size - h) / 2, size, size].join(' '))
  root.setAttribute('width', String(Math.max(width, height)))
  root.setAttribute('height', String(Math.max(width, height)))
  return new XMLSerializer().serializeToString(root)
}

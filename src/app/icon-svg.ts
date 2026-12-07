import { iconNamePattern, normaliseIconName, type IconRules } from '../domain/icon-library.ts'

const svgNS = 'http://www.w3.org/2000/svg'
const shapes = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'])
const tags = new Set(['svg', 'g', ...shapes])
const attributes = new Set('viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points transform stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset fill fill-rule clip-rule opacity fill-opacity stroke-opacity vector-effect'.split(' '))
const styled = new Set([...attributes].filter(name => /stroke|fill|opacity/.test(name)))
const entries = (root: Element) => [root, ...root.querySelectorAll('*')]
const numericList = (value: string | null) => (value ?? '').trim().split(/[\s,]+/).map(Number)

export type IconCheck = { label: string; result: 'pass' | 'warning' | 'fail' | 'info'; value: string; fix?: string }

function read(svg: string) {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
  if (root.localName !== 'svg' || root.namespaceURI !== svgNS) return
  for (const node of entries(root)) {
    if (node.localName === 'title' || node.localName === 'desc' || node.localName === 'metadata') { node.remove(); continue }
    if (node.namespaceURI !== svgNS || !tags.has(node.localName) || (node !== root && node.localName === 'svg')) return
    const style = node.getAttribute('style')
    if (style) for (const rule of style.split(';')) {
      const [name, value] = rule.split(':').map(part => part.trim())
      if (name && value && styled.has(name)) node.setAttribute(name, value)
    }
    for (const attr of [...node.attributes]) {
      if (!attributes.has(attr.name) || /url\s*\(|javascript:/i.test(attr.value)) node.removeAttribute(attr.name)
    }
  }
  if (!entries(root).some(node => shapes.has(node.localName))) return
  root.setAttribute('xmlns', svgNS)
  return root
}

function canvas(root: Element) {
  const box = numericList(root.getAttribute('viewBox'))
  if (box.length === 4 && box.every(Number.isFinite) && box[2]! > 0 && box[3]! > 0) return box as [number, number, number, number]
  const w = Number.parseFloat(root.getAttribute('width') ?? ''), h = Number.parseFloat(root.getAttribute('height') ?? '')
  return w > 0 && h > 0 ? [0, 0, w, h] as const : undefined
}

function inherited(node: Element, name: string, fallback: string): string {
  return node.getAttribute(name) ?? (node.parentElement ? inherited(node.parentElement, name, fallback) : fallback)
}

function drawingBounds(root: Element) {
  const host = document.createElementNS(svgNS, 'svg')
  const group = document.createElementNS(svgNS, 'g')
  group.append(...[...root.children].map(node => node.cloneNode(true)))
  host.append(group)
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:absolute; visibility:hidden; pointer-events:none; width:0; height:0; overflow:hidden'
  document.body.append(host)
  try { return group.getBBox() } catch { return undefined } finally { host.remove() }
}

export function inspectIcon(svg: string, name: string, rules: IconRules) {
  const root = read(svg)
  const checks: IconCheck[] = []
  const add = (label: string, pass: boolean, value: string, fix?: string, severity: 'fail' | 'warning' = 'fail') =>
    checks.push({ label, result: pass ? 'pass' : severity, value, ...(!pass && fix ? { fix } : {}) })
  if (!root) return { checks: [{ label: 'SVG drawing', result: 'fail', value: 'Use vector paths or shapes. Text, images and special effects require redrawing.' }] as IconCheck[] }
  const paths = entries(root).filter(node => shapes.has(node.localName))
  const paints = new Set(paths.flatMap(node => [node.localName === 'line' ? 'none' : inherited(node, 'fill', 'black'), inherited(node, 'stroke', 'none')])
    .map(value => value.toLowerCase()).filter(value => value !== 'none'))
  const lines = paths.filter(node => inherited(node, 'stroke', 'none') !== 'none')
  const thickness = [...new Set(lines.map(node => Number.parseFloat(inherited(node, 'stroke-width', '1'))))]
  const box = canvas(root)
  add('Canvas', Boolean(box && box[0] === 0 && box[1] === 0 && box[2] === rules.canvas && box[3] === rules.canvas &&
    root.hasAttribute('viewBox')), box ? box[2] + ' × ' + box[3] : 'Missing canvas', box ? 'Fit to ' + rules.canvas + ' px' : undefined)
  const bounds = drawingBounds(root)
  const margin = box && bounds && (bounds.width || bounds.height) ? Math.min(bounds.x - box[0], bounds.y - box[1],
    box[0] + box[2] - bounds.x - bounds.width, box[1] + box[3] - bounds.y - bounds.height) : undefined
  if (margin !== undefined) add('Inside the safe area', margin >= rules.margin - .01, margin.toFixed(2) + ' px margin',
    'Fit drawing inside the safe area', 'warning')
  if (rules.fill === 'outline' || lines.length) {
    add('Line thickness', thickness.length === 1 && Math.abs(thickness[0]! - rules.stroke) < .001,
      thickness.length ? thickness.join(', ') + ' px' : 'No lines', 'Set line weight to ' + rules.stroke, 'warning')
    add('Caps and joins', lines.length > 0 && lines.every(node => inherited(node, 'stroke-linecap', 'butt') === rules.cap &&
      inherited(node, 'stroke-linejoin', 'miter') === rules.join), rules.cap + ' · ' + rules.join,
    'Set caps and joins to match Style', 'warning')
  }
  const filled = paths.filter(node => inherited(node, 'fill', 'black') !== 'none' && node.localName !== 'line')
  add('Style', rules.fill === 'outline' ? filled.length === 0 : filled.length > 0,
    filled.length ? 'Has fills' : 'Outlines only', rules.fill === 'outline' && filled.every(node => lines.includes(node)) ? 'Remove solid fill' : undefined)
  add('Colour', paints.size <= 1, paints.size > 1 ? 'Several colours require redrawing' : 'Single colour')
  if (paints.size === 1) add('Uses inherited colour', paints.has('currentcolor'), paints.has('currentcolor') ? 'Inherited' : 'Fixed colour',
    'Use inherited colour', 'warning')
  add('Name', iconNamePattern.test(name), iconNamePattern.test(name) ? 'Lowercase with dashes' : name, 'Use ' + normaliseIconName(name))
  return { checks, margin, shape: bounds && (bounds.width || bounds.height) ?
    (Math.max(bounds.width, bounds.height) < rules.canvas * .56 ? 'Small mark' : bounds.width > bounds.height * 1.3 ? 'Wide'
      : bounds.height > bounds.width * 1.3 ? 'Tall' : paths.length === 1 && paths[0]?.localName === 'rect' ? 'Square' : 'Round') : undefined }
}

export function safeIcon(svg: string) {
  const root = read(svg)
  return root ? new XMLSerializer().serializeToString(root) : undefined
}

function applyStrokeScaling(root: Element, keepStroke: boolean) {
  let changed = false
  for (const shape of entries(root)) {
    if (!shapes.has(shape.localName) || inherited(shape, 'stroke', 'none') === 'none') continue
    if (keepStroke && shape.getAttribute('vector-effect') !== 'non-scaling-stroke') {
      shape.setAttribute('vector-effect', 'non-scaling-stroke')
      changed = true
    } else if (!keepStroke && shape.hasAttribute('vector-effect')) {
      shape.removeAttribute('vector-effect')
      changed = true
    }
  }
  return changed
}

export function iconSvgWithStrokeScaling(svg: string, smaller: IconRules['smaller']) {
  const root = read(svg)
  return root && applyStrokeScaling(root, smaller === 'keep') ? new XMLSerializer().serializeToString(root) : svg
}

export function previewIconAtSize(svg: string, size: number, keepStroke: boolean) {
  const root = read(svg)
  if (!root) return svg
  root.setAttribute('width', String(size))
  root.setAttribute('height', String(size))
  applyStrokeScaling(root, keepStroke)
  return new XMLSerializer().serializeToString(root)
}

function transformDrawing(root: Element, transform: string) {
  const group = root.ownerDocument.createElementNS(svgNS, 'g')
  group.setAttribute('transform', transform)
  group.append(...root.children)
  root.append(group)
}

export function fixIcon(svg: string, rules: IconRules) {
  const root = read(svg)
  const box = root && canvas(root)
  if (!root || !box) return
  const old = inspectIcon(svg, 'icon', rules)
  if (old.checks.some(check => check.result === 'fail' && !check.fix)) return
  const [x, y, w, h] = box
  const scale = rules.canvas / Math.max(w, h)
  const paths = entries(root).filter(node => shapes.has(node.localName))
  for (const path of paths) {
    const stroke = inherited(path, 'stroke', 'none')
    path.setAttribute('fill', rules.fill === 'outline' ? 'none' : inherited(path, 'fill', 'black') === 'none' ? 'none' : 'currentColor')
    if (stroke !== 'none') {
      path.setAttribute('stroke', 'currentColor')
      path.setAttribute('stroke-width', String(rules.stroke))
      path.setAttribute('stroke-linecap', rules.cap)
      path.setAttribute('stroke-linejoin', rules.join)
    }
  }
  if (x || y || w !== rules.canvas || h !== rules.canvas) {
    transformDrawing(root, `translate(${(rules.canvas - w * scale) / 2} ${(rules.canvas - h * scale) / 2}) scale(${scale}) translate(${-x} ${-y})`)
  }
  const bounds = drawingBounds(root)
  const safeEnd = rules.canvas - rules.margin
  if (bounds && (bounds.width || bounds.height) && (bounds.x < rules.margin - .01 || bounds.y < rules.margin - .01 ||
    bounds.x + bounds.width > safeEnd + .01 || bounds.y + bounds.height > safeEnd + .01)) {
    const fit = Math.min(1, (safeEnd - rules.margin) / Math.max(bounds.width, bounds.height))
    const left = Math.min(Math.max(bounds.x, rules.margin), safeEnd - bounds.width * fit)
    const top = Math.min(Math.max(bounds.y, rules.margin), safeEnd - bounds.height * fit)
    transformDrawing(root, `translate(${left} ${top}) scale(${fit}) translate(${-bounds.x} ${-bounds.y})`)
  }
  root.setAttribute('viewBox', `0 0 ${rules.canvas} ${rules.canvas}`)
  root.setAttribute('width', String(rules.canvas))
  root.setAttribute('height', String(rules.canvas))
  applyStrokeScaling(root, rules.smaller === 'keep')
  return new XMLSerializer().serializeToString(root)
}

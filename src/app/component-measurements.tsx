import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './component-measurements.css'

export type ComponentMeasurement = { style: string; label: string; value: string | number }
type Point = { x: number; y: number }
type Box = Point & { width: number; height: number }
type Guide = { target: Point; boxes?: Box[]; path?: string }

function measurementGuide(style: string, box: Box, css: CSSStyleDeclaration, gap: Box | undefined): Guide | undefined {
  const { x, y, width, height } = box
  const right = x + width, bottom = y + height
  const center = { x: x + width / 2, y: y + height / 2 }
  const number = (value: string) => Number.parseFloat(value) || 0
  const name = style.toLowerCase()
  if (name.startsWith('padding')) {
    const left = number(css.paddingLeft), top = number(css.paddingTop)
    const rightPadding = number(css.paddingRight), bottomPadding = number(css.paddingBottom)
    const inline = [{ x, y, width: left, height }, { x: right - rightPadding, y, width: rightPadding, height }]
    if (css.direction === 'rtl') inline.reverse()
    const block = [{ x, y, width, height: top }, { x, y: bottom - bottomPadding, width, height: bottomPadding }]
    const boxes = name === 'padding' ? [...inline, ...block] : name === 'paddingleft' ? [{ x, y, width: left, height }]
      : name === 'paddingright' ? [{ x: right - rightPadding, y, width: rightPadding, height }]
        : name === 'paddingtop' ? [block[0]!] : name === 'paddingbottom' ? [block[1]!]
          : name.includes('inline') ? inline : block
    const areas = name.endsWith('start') ? boxes.slice(0, 1) : name.endsWith('end') ? boxes.slice(-1) : boxes
    const first = areas[0]!
    return { boxes: areas.filter(area => area.width > 0 && area.height > 0),
      target: { x: first.x + first.width / 2, y: first.y + first.height / 2 } }
  }
  if (name.includes('radius')) {
    const corners = [
      { x, y, dx: 1, dy: 1, value: css.borderTopLeftRadius },
      { x: right, y, dx: -1, dy: 1, value: css.borderTopRightRadius },
      { x: right, y: bottom, dx: -1, dy: -1, value: css.borderBottomRightRadius },
      { x, y: bottom, dx: 1, dy: -1, value: css.borderBottomLeftRadius },
    ]
    const cornerIndex = ['bordertopleftradius', 'bordertoprightradius', 'borderbottomrightradius', 'borderbottomleftradius'].indexOf(name)
    const shown = cornerIndex === -1 ? corners : [corners[cornerIndex]!]
    const radius = (value: string, length: number) => Math.min(length / 2,
      Math.max(2, value.endsWith('%') ? number(value) * length / 100 : number(value)))
    const arcs = shown.map(corner => {
      const [horizontal = '0', vertical = horizontal] = corner.value.split(' ')
      const rx = radius(horizontal, width), ry = radius(vertical, height)
      return { path: `M ${corner.x} ${corner.y + corner.dy * ry} Q ${corner.x} ${corner.y} ${corner.x + corner.dx * rx} ${corner.y}`,
        target: { x: corner.x + corner.dx * rx / 4, y: corner.y + corner.dy * ry / 4 } }
    })
    return { path: arcs.map(arc => arc.path).join(' '), target: arcs[0]!.target }
  }
  if (name.includes('height')) {
    const length = name === 'minheight' ? Math.min(height, number(css.minHeight)) : height
    const edge = x - 7
    return { path: `M ${edge - 3} ${y} h 6 M ${edge} ${y} v ${length} m -3 0 h 6`, target: { x: edge, y: y + length / 2 } }
  }
  if (name.includes('gap') && gap && gap.width > 0) {
    const end = gap.x + gap.width
    return { path: `M ${gap.x} ${center.y - 3} v 6 M ${gap.x} ${center.y} H ${end} m 0 -3 v 6`,
      target: { x: gap.x + gap.width / 2, y: center.y } }
  }
}

export function ComponentMeasurements({ measurements, children }: { measurements: readonly ComponentMeasurement[]; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const badges = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number>()
  const [focused, setFocused] = useState<number>()
  const [geometry, setGeometry] = useState<{ width: number; height: number; guides: (Guide & { index: number; start: Point })[] }>()
  const highlighted = hovered ?? focused

  useLayoutEffect(() => {
    const root = frame.current
    const labels = badges.current
    const specimen = root?.querySelector<HTMLElement>('.component-specimen')
    if (!root || !labels || !specimen) return
    const update = () => {
      const bounds = root.getBoundingClientRect()
      const width = root.offsetWidth, height = root.offsetHeight
      if (!width || !height || !bounds.width || !bounds.height) return
      const scaleX = width / bounds.width, scaleY = height / bounds.height
      const relativeBox = (element: Element): Box => {
        const rect = element.getBoundingClientRect()
        return { x: (rect.left - bounds.left) * scaleX, y: (rect.top - bounds.top) * scaleY,
          width: rect.width * scaleX, height: rect.height * scaleY }
      }
      const css = getComputedStyle(specimen)
      const box = relativeBox(specimen)
      const icon = specimen.querySelector('.component-specimen-icon')
      const text = specimen.querySelector('.component-measured-label')
      const gap = icon && text ? (() => {
        const [left, right] = [relativeBox(icon), relativeBox(text)].sort((a, b) => a.x - b.x) as [Box, Box]
        return { x: left.x + left.width, y: 0, width: right.x - left.x - left.width, height: 0 }
      })() : undefined
      const guides = measurements.flatMap((measurement, index) => {
        const badge = labels.children[index]
        const guide = measurementGuide(measurement.style, box, css, gap)
        if (!badge || !guide) return []
        const anchor = relativeBox(badge)
        return [{ ...guide, index, start: { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height } }]
      })
      setGeometry({ width, height, guides })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(root)
    observer.observe(labels)
    observer.observe(specimen)
    return () => observer.disconnect()
  }, [measurements])

  return <div className="component-measured-preview" ref={frame}>
    <div className="component-measurements" ref={badges}>
      {measurements.map(({ style, label, value }, index) => <code key={style} tabIndex={0} data-measure={style.toLowerCase()}
        data-highlighted={highlighted === index || undefined} onPointerEnter={() => setHovered(index)} onPointerLeave={() => setHovered(undefined)}
        onFocus={event => {
          setFocused(index)
          if (event.currentTarget.matches(':focus-visible')) setHovered(undefined)
        }} onBlur={() => setFocused(undefined)}>{label} · {value}</code>)}
    </div>
    {children}
    {geometry && <svg className="component-measure-overlay" viewBox={`0 0 ${geometry.width} ${geometry.height}`} aria-hidden="true">
      {geometry.guides.map(({ index, start, target, boxes, path }) => <g key={index}
        data-measure={measurements[index]?.style.toLowerCase()} data-highlighted={highlighted === index || undefined}>
        <path className="component-measure-link" d={`M ${start.x} ${start.y} C ${start.x} ${start.y + 10} ${target.x} ${target.y - 10} ${target.x} ${target.y}`} />
        {boxes?.map((box, area) => <rect key={area} {...box} className="component-measure-area" />)}
        {path && <path className="component-measure-mark" d={path} />}
      </g>)}
    </svg>}
  </div>
}

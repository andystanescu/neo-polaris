import { useState } from 'react'
import { typeFamily, typeStyleIds, typeStyleName, typographyLineRatio, typographyRoles, type TypographyDesign } from '../domain/typography.ts'
import { ComplianceRow } from './compliance-row.tsx'
import { FilterTag } from './filter-tag.tsx'
import { TextInput } from './form-fields.tsx'
import { RoleChip, TypographySample } from './typography-components.tsx'
import { typographyMetric, typographySampleText } from './typography-styles.tsx'

export function typographyScaleChecks(design: TypographyDesign) {
  const styles = Object.entries(design.styles)
  const hierarchy = ['display', 'heading'].flatMap(categoryId => {
    const category = design.settings.categories.find(item => item.id === categoryId)
    return category ? typeStyleIds(design, category).sort((a, b) => typeStyleName(design, a).localeCompare(typeStyleName(design, b), undefined, { numeric: true })) : []
  })
  const steps = hierarchy.slice(1).flatMap((id, index) => {
    const previous = hierarchy[index]!
    const larger = design.styles[previous]?.fontSize, smaller = design.styles[id]?.fontSize
    return larger && smaller ? [{ name: typeStyleName(design, previous) + ' → ' + typeStyleName(design, id),
      before: larger, after: smaller, ratio: larger / smaller }] : []
  })
  const tooSmall = styles.filter(([, style]) => style.fontSize !== undefined && style.fontSize < 12).map(([id]) => id)
  const heightCheck = (categoryId: string, minimum: number) => {
    const category = design.settings.categories.find(item => item.id === categoryId)
    return category ? typeStyleIds(design, category).filter(id => {
      const ratio = typographyLineRatio(design.styles[id]!)
      return ratio !== undefined && ratio < minimum
    }) : []
  }
  const noFamily = styles.filter(([id]) => !typeFamily(design, id)).map(([id]) => id)
  const lineHeight = [...heightCheck('display', 1.2), ...heightCheck('heading', 1.2)]
  const bodyHeight = heightCheck('body', 1.4)
  const names = (ids: string[]) => ids.map(id => typeStyleName(design, id)).join(', ')
  const checks = [
    { label: 'Every style has a family', value: noFamily.length ? names(noFamily) : styles.length + ' of ' + styles.length, warning: !!noFamily.length },
    { label: 'Size at least 12px', value: tooSmall.length ? names(tooSmall) : 'Met', warning: !!tooSmall.length },
    { label: 'Heading line height ≥ 1.2×', value: lineHeight.length ? names(lineHeight) : 'Met', warning: !!lineHeight.length },
    { label: 'Body line height ≥ 1.4×', value: bodyHeight.length ? names(bodyHeight) : 'Met', warning: !!bodyHeight.length },
    { label: 'Hierarchy order kept', value: steps.some(step => step.ratio <= 1) ? 'Review heading sizes' : 'Met', warning: steps.some(step => step.ratio <= 1) },
  ]
  return { steps, checks }
}

export function TypographyScale({ design }: { design: TypographyDesign }) {
  const [viewport, setViewport] = useState('Desktop')
  const [custom, setCustom] = useState(false)
  const [text, setText] = useState('')
  const { steps, checks } = typographyScaleChecks(design)
  const count = Object.keys(design.styles).length
  const { families, roles, categories } = design.settings
  return <div className="type-scale-layout">
    <section className="onboarding-panel type-scale">
      <header className="type-panel-heading">
        <div><h2>{count ? 'All ' + count + ' styles' : 'Scale preview'}</h2>
          <p className="type-note">Values from Styles · {families.length} {families.length === 1 ? 'family' : 'families'}</p></div>
        <div className="type-scale-controls">
          <div className="type-segment" role="group" aria-label="Preview width">
            {['Desktop', 'Tablet', 'Phone'].map(value => <button key={value} type="button" aria-pressed={viewport === value} onClick={() => setViewport(value)}>{value}</button>)}
          </div>
          <div className="type-filter-tags" role="group" aria-label="Preview text">
            <FilterTag label="Sample text" selected={!custom} onClick={() => setCustom(false)} />
            <FilterTag label="Your text" selected={custom} onClick={() => setCustom(true)} />
          </div>
        </div>
      </header>
      {custom && <TextInput label="Your preview text" value={text} onChange={event => setText(event.currentTarget.value)} error={undefined} />}
      {count ? categories.map(category => {
        const ids = typeStyleIds(design, category)
        if (!ids.length) return null
        return <section className="type-scale-category" key={category.id}>
          <h3>{category.name} · {category.role}</h3>
          <ul className="type-style-list">{ids.map(id => <li className="type-scale-row" key={id}>
            <div><strong>{typeStyleName(design, id)}</strong><code>{typographyMetric(design, id)}</code><RoleChip role={category.role} /></div>
            <div className="type-scale-sample" data-viewport={viewport}>
              <TypographySample design={design} id={id}>{(custom && text.trim()) || typographySampleText(design, id)}</TypographySample>
            </div>
          </li>)}</ul>
        </section>
      }) : <p className="type-note">Add a type style on the Styles tab to see it at its actual size.</p>}
    </section>
    <aside className="type-scale-side">
      <section className="onboarding-panel">
        <h2>Steps between headings</h2><p className="type-note">Under 1.15×, readers may struggle to tell two heading levels apart.</p>
        {steps.length ? <ul className="type-step-list">{steps.map(step => <li key={step.name} data-warning={step.ratio < 1.15}>
          <strong>{step.name}</strong><code>{step.before} → {step.after} · {step.ratio.toFixed(2)}×</code></li>)}</ul>
          : <p className="type-note">Add two heading sizes to compare their steps.</p>}
      </section>
      <section className="onboarding-panel"><h2>Checks</h2>
        <ul className="type-compliance">{checks.map(check => <ComplianceRow key={check.label} size="compact"
          result={!count ? 'info' : check.warning ? 'warning' : 'pass'} check={check.label} value={count ? check.value : '—'} />)}</ul>
        <p className="type-note">Scale guidance helps identify text that may be hard to read or distinguish.</p>
      </section>
      <section className="onboarding-panel"><h2>Who styles what</h2><ul className="type-role-usage">
        {typographyRoles.map(role => <li key={role}><RoleChip role={role} /> <span>{roles[role]
          ? roles[role] + ' · ' + categories.filter(category => category.role === role).reduce((total, category) => total + typeStyleIds(design, category).length, 0) + ' styles'
          : role === 'Accent' ? 'No family · optional' : 'No family assigned'}</span></li>)}
      </ul></section>
    </aside>
  </div>
}

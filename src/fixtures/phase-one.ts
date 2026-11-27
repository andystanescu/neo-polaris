import type { Arrangement, ComponentVersion, LayoutVersion, PatternVersion, Project, Reference, Region } from '../domain/project.ts'

export const phaseOneEntries = {
  component: { entityId: 'component-button', versionId: 'version-button-initial', kind: 'component' },
  pattern: { entityId: 'pattern-cta', versionId: 'version-cta-initial', kind: 'pattern' },
  layout: { entityId: 'layout-landing', versionId: 'version-landing-initial', kind: 'layout' },
} as const satisfies { [K in Reference['kind']]: Reference<K> }

const button: ComponentVersion = {
  id: phaseOneEntries.component.versionId,
  entityId: phaseOneEntries.component.entityId,
  number: '1.0',
  kind: 'component',
  contract: {
    purpose: 'action',
    intendedUse: 'Trigger an action provided by the consuming application.',
    behaviour: ['Use native button activation and expose an action callback to the consumer.'],
    accessibility: ['Use the visible label as the accessible name.', 'Provide a visible keyboard focus indicator.'],
  },
  structure: {
    element: 'button',
    content: 'label',
    styles: { backgroundColor: 'fill', color: 'text', padding: 'padding', borderRadius: 'radius' },
  },
  properties: {
    label: { kind: 'text', value: 'Get started' },
    fill: { kind: 'colours', token: 'colour.action.fill' },
    text: { kind: 'colours', token: 'colour.action.text' },
    focus: { kind: 'colours', token: 'colour.focus' },
    padding: { kind: 'spacing', token: 'spacing.action' },
    radius: { kind: 'radii', token: 'radius.action' },
  },
}

const stacked: Arrangement = { flow: 'column', alignment: 'stretch', gap: 'spacing.region' }
const primaryAction: Region<'component'> = {
  id: 'primary-action',
  accepts: { kinds: ['component'], purposes: ['action'], minItems: 1, maxItems: 1 },
  base: stacked,
  responsive: [{ from: 'breakpoint.wide', flow: 'row', alignment: 'center', gap: 'spacing.region' }],
  items: [phaseOneEntries.component],
}

const callToAction: PatternVersion = {
  id: phaseOneEntries.pattern.versionId,
  entityId: phaseOneEntries.pattern.entityId,
  number: '1.0',
  kind: 'pattern',
  contract: {
    purpose: 'action',
    intendedUse: 'Present a prompt with a primary action and an optional supporting action.',
    behaviour: ['Include the supporting action region when populated.'],
    accessibility: ['Preserve reading and focus order across responsive arrangements.'],
  },
  properties: {
    heading: { kind: 'text', value: 'Ready to get started?' },
    surface: { kind: 'colours', token: 'colour.surface' },
  },
  regions: [
    primaryAction,
    {
      ...primaryAction,
      id: 'supporting-action',
      accepts: { ...primaryAction.accepts, minItems: 0 },
      items: [],
    },
  ],
}

const landing: LayoutVersion = {
  id: phaseOneEntries.layout.versionId,
  entityId: phaseOneEntries.layout.entityId,
  number: '1.0',
  kind: 'layout',
  contract: {
    purpose: 'display',
    intendedUse: 'Place an action element in a reusable landing section.',
    behaviour: ['Use the base arrangement at narrow widths.'],
    accessibility: ['Allow content to reflow while preserving reading and focus order.'],
  },
  properties: { padding: { kind: 'spacing', token: 'spacing.region' } },
  regions: [{
    id: 'content',
    accepts: { kinds: ['component', 'pattern'], purposes: ['action'], minItems: 1, maxItems: 1 },
    base: stacked,
    responsive: [{ from: 'breakpoint.wide', flow: 'row', alignment: 'center', gap: 'spacing.region' }],
    items: [phaseOneEntries.pattern],
  }],
}

export const phaseOneProject: Project = {
  schemaVersion: 1,
  foundations: {
    colours: {
      'colour.action.fill': '#f97316',
      'colour.action.text': '#0b1424',
      'colour.focus': '#0b1424',
      'colour.surface': '#f5f0e8',
    },
    spacing: { 'spacing.action': 16, 'spacing.region': 24 },
    radii: { 'radius.action': 10 },
    breakpoints: { 'breakpoint.wide': 768 },
  },
  entities: {
    [button.entityId]: { id: button.entityId, kind: 'component', name: 'Button' },
    [callToAction.entityId]: { id: callToAction.entityId, kind: 'pattern', name: 'Call to action' },
    [landing.entityId]: { id: landing.entityId, kind: 'layout', name: 'Landing section' },
  },
  versions: { [button.id]: button, [callToAction.id]: callToAction, [landing.id]: landing },
}

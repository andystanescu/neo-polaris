import type { Foundations } from './foundations.ts'

export const categoryNames = {
  colours: 'Colours', typography: 'Typography', spacing: 'Spacing', sizes: 'Sizes',
  radii: 'Radii', elevation: 'Elevation', breakpoints: 'Breakpoints', icons: 'Icons',
} satisfies Record<keyof Foundations, string>
export type Category = keyof typeof categoryNames
export const categories = Object.keys(categoryNames) as Category[]
export const entityAreas = { component: 'components', pattern: 'patterns', layout: 'layouts' } as const


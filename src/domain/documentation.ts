export const docGroups = ['About', 'Build', 'Guide', 'Check'] as const

export const docSections = [
  { id: 'overview', title: 'Overview', group: 'About', required: true },
  { id: 'anatomy', title: 'Anatomy', group: 'About', required: true },
  { id: 'variants', title: 'Variants', group: 'About', required: true },
  { id: 'building', title: 'Building it', group: 'Build', required: false },
  { id: 'applying', title: 'Applying it', group: 'Build', required: false },
  { id: 'using', title: 'Using it', group: 'Build', required: false },
  { id: 'usage', title: 'Usage', group: 'Guide', required: true },
  { id: 'examples', title: 'Do and don’t', group: 'Guide', required: true },
  { id: 'content', title: 'Content', group: 'Guide', required: true },
  { id: 'accessibility', title: 'Accessibility', group: 'Check', required: true },
  { id: 'decisions', title: 'Open calls', group: 'Check', required: false },
  { id: 'related', title: 'Related', group: 'Check', required: true },
] as const

export type DocSectionId = typeof docSections[number]['id']
export type WrittenDocBlock = { id: string; label: string; body: string }
export type Documentation = {
  written?: Partial<Record<DocSectionId, readonly WrittenDocBlock[]>>
  reviewed?: Partial<Record<DocSectionId, string>>
}
export type DocStarter = NonNullable<Documentation['written']>
export type DocSectionStatus = 'ready' | 'auto' | 'review' | 'missing'

export function docWrittenBlocks(id: DocSectionId, docs: Documentation, defaults: DocStarter) {
  return docs.written?.[id] ?? defaults[id] ?? []
}

export function docSectionReview(id: DocSectionId, docs: Documentation, defaults: DocStarter, generated: boolean,
  reviewKey?: string) {
  const blocks = docWrittenBlocks(id, docs, defaults)
  const filled = blocks.some(block => block.body.trim().length > 0)
  const signature = JSON.stringify([blocks, reviewKey])
  const reviewed = docs.reviewed?.[id]
  const current = reviewed === signature || (reviewed === undefined && docs.written?.[id] === undefined && reviewKey === undefined)
  const status: DocSectionStatus = !filled ? generated ? 'auto' : 'missing' : current ? 'ready' : 'review'
  return { blocks, filled, signature, status }
}

export function changedDocSections(before: Documentation | undefined, after: Documentation | undefined) {
  return docSections.filter(({ id }) => JSON.stringify(before?.written?.[id]) !== JSON.stringify(after?.written?.[id]) ||
    before?.reviewed?.[id] !== after?.reviewed?.[id])
}

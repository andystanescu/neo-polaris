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
export const docRequirements = { required: 'Required', optional: 'Optional', 'not-applicable': 'Not applicable' } as const
export type DocRequirement = keyof typeof docRequirements
export type WrittenDocBlock = { id: string; label: string; body: string }
export type Documentation = {
  written?: Partial<Record<DocSectionId, readonly WrittenDocBlock[]>>
  reviewed?: Partial<Record<DocSectionId, string>>
  requirements?: Partial<Record<DocSectionId, DocRequirement>>
}
export type DocStarter = NonNullable<Documentation['written']>
export type DocSectionStatus = 'ready' | 'auto' | 'review' | 'missing' | 'optional' | 'not-applicable'

export function docSectionRequirement(id: DocSectionId, docs?: Documentation): DocRequirement {
  return docs?.requirements?.[id] ?? (docSections.find(section => section.id === id)?.required ? 'required' : 'optional')
}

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
  const requirement = docSectionRequirement(id, docs)
  const status: DocSectionStatus = requirement === 'not-applicable' ? 'not-applicable'
    : !filled && generated ? 'auto' : filled && current ? 'ready'
    : requirement === 'optional' ? 'optional' : filled ? 'review' : 'missing'
  return { blocks, filled, current, signature, status, requirement }
}

export function changedDocSections(before: Documentation | undefined, after: Documentation | undefined) {
  return docSections.filter(({ id }) => JSON.stringify(before?.written?.[id]) !== JSON.stringify(after?.written?.[id]) ||
    before?.reviewed?.[id] !== after?.reviewed?.[id] || docSectionRequirement(id, before) !== docSectionRequirement(id, after))
}

export function restoreDocSection(id: DocSectionId, docs: Documentation, source: Documentation): Documentation {
  function restore<T>(current: Partial<Record<DocSectionId, T>> = {}, saved: Partial<Record<DocSectionId, T>> = {}) {
    const values = { ...current }
    const value = saved[id]
    if (value === undefined) delete values[id]
    else values[id] = value
    return values
  }
  return { written: restore(docs.written, source.written), reviewed: restore(docs.reviewed, source.reviewed),
    requirements: restore(docs.requirements, source.requirements) }
}

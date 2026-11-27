import type { ResolvedComposition } from '../domain/composition.ts'

export type ReactExport = {
  readonly entryFile: string
  readonly files: Readonly<Record<string, string>>
  readonly peerDependencies: Readonly<{ react: string }>
}

/**
 * The output includes the source and styles needed to render the resolved
 * composition. Consumers supply application actions through React props.
 */
export type ExportReact = (composition: ResolvedComposition) => ReactExport

import { useRef } from 'react'
import { elementReactDownload } from '../domain/element-react-export.ts'
import type { ComponentCell } from '../domain/component-editor.ts'
import type { Entity, Project, Version } from '../domain/project.ts'
import { reactDependencyFiles } from '../domain/react-download-package.ts'
import { zipFiles } from '../domain/zip-files.ts'
import { compositionReactDownload } from './composition-download.ts'
import type { FoundationRelease } from './component-editor-controls.tsx'
import { downloadBlob, downloadReact } from './download-file.ts'
import type { HeaderMenuAction } from './page-header.tsx'
import { useToast } from './toast.tsx'

export type ReactAssetExport = { project: Project; version: Version; entity: Entity; inputCell?: ComponentCell }

export function useReactAssetDownloadMenu(target: ReactAssetExport | undefined, release: FoundationRelease | undefined,
  disabledReason?: string): HeaderMenuAction {
  const busy = useRef(false)
  const toast = useToast()
  const kind = target?.entity.kind ?? 'element'

  async function download(scope: 'element' | 'dependencies') {
    if (!target || !release || disabledReason || busy.current) return
    busy.current = true
    const { project, version, entity } = target
    const compose = (source: Version, owner: Entity, embedIcon = true) =>
      compositionReactDownload(project, source, owner, release.bindings, release.darkElevation,
        undefined, undefined, source === version ? target.inputCell : undefined, embedIcon)
    try {
      if (scope === 'element') {
        downloadReact(version.kind === 'component' ? compose(version, entity, false)
          : elementReactDownload(project, version, entity, release.bindings))
      } else {
        const files = reactDependencyFiles(project, version, release, source => {
          const owner = project.entities[source.entityId]
          if (!owner) throw new Error('A referenced design-system asset could not be found.')
          return compose(source, owner)
        })
        downloadBlob(files[0]!.name.replace(/\.tsx$/, '-with-dependencies.zip'),
          await zipFiles(files.map(({ name, source }) => ({ name, blob: new Blob([source], { type: 'text/plain' }) }))))
      }
    } catch (cause) {
      toast.show({ tone: 'danger', title: 'React download failed',
        ...(cause instanceof Error ? { message: cause.message } : {}) })
    } finally { busy.current = false }
  }

  return { label: 'Download React', disabled: Boolean(disabledReason || !target || !release),
    ...(disabledReason ? { disabledReason } : {}),
    menuActions: [
      { label: kind[0]!.toUpperCase() + kind.slice(1) + ' only', onClick: () => { void download('element') } },
      { label: 'Include dependencies', onClick: () => { void download('dependencies') } },
    ] }
}

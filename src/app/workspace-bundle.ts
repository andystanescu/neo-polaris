import { emptyFoundationGroups } from '../domain/json-foundations.ts'
import { normaliseIconName } from '../domain/icon-library.ts'
import { readImportZip, bundlePath } from '../domain/read-import-zip.ts'
import { readJsonTokenFiles, type LogoSlot, type ReviewedJsonFile } from '../domain/workspace-import.ts'
import { safeIcon } from './icon-svg.ts'
import { parseLogoSvg } from './branding-svg.ts'
import { readCssComponents } from '../domain/css-component-import.ts'
import type { Foundations } from '../domain/foundations.ts'
import type { SemanticBindings } from '../domain/colours.ts'

export async function readWorkspaceImportFiles(files: readonly File[], signal: AbortSignal, existing?: Foundations, bindings?: SemanticBindings) {
  const reviewed: ReviewedJsonFile[] = [], errors: string[] = []
  for (const file of files) {
    if (signal.aborted) break
    try {
      const isZip = /\.zip$/i.test(file.name)
      const entries = isZip ? await readImportZip(file, signal) : new Map([[file.name, file]])
      const manifest = isZip ? entries.get('polaris-import.json') : undefined
      const artwork = new Map<string, { icon?: string; logo?: LogoSlot }>()
      let manifestInvalid = false
      const expected: string[] = []
      const findings: ReviewedJsonFile['result']['unsupported'] = []
      if (manifest) {
        try {
          const data = JSON.parse(await manifest.text())
          if (data?.schemaVersion !== 1) throw new Error('Use schemaVersion 1 in polaris-import.json.')
          function add(path: unknown, target: { icon?: string; logo?: LogoSlot }) {
            if (typeof path !== 'string' || !bundlePath(path) || !/\.svg$/i.test(path)) throw new Error('Use relative SVG paths in polaris-import.json.')
            if (artwork.has(path)) throw new Error('Assign each SVG path once in polaris-import.json.')
            artwork.set(path, target)
            expected.push(path)
          }
          for (const slot of ['full', 'dark', 'small'] as const) {
            if (data.logos?.[slot] !== undefined) add(data.logos[slot], { logo: slot })
          }
          if (Array.isArray(data.icons)) for (const item of data.icons) {
            const id = typeof item?.id === 'string' ? normaliseIconName(item.id) : ''
            if (!id) throw new Error('Give each manifest icon a stable id.')
            add(item.path, { icon: id })
          }
        } catch (error) {
          manifestInvalid = true
          findings.push({ token: 'polaris-import.json', reason: String(error instanceof Error ? error.message : error) })
        }
      }
      for (const [path, entry] of entries) {
        signal.throwIfAborted()
        const name = isZip ? `${file.name} · ${path}` : path
        if (/\.json$/i.test(path) && entry !== manifest) {
          const result = await readJsonTokenFiles([entry], signal, existing?.colours, bindings, existing)
          for (const item of result.reviewed) reviewed.push({ ...item, file: { name, size: entry.size } })
          for (const reason of result.errors) findings.push({ token: path, reason })
        } else if (/\.css$/i.test(path)) {
          if (entry.size > 5_000_000) { findings.push({ token: path, reason: 'CSS files must be 5 MB or smaller.' }); continue }
          const parsed = readCssComponents(await entry.text(), name, entry.name)
          const unsupported = parsed.findings.map(item => ({
            token: item.selector, reason: item.reason + (item.declaration ? ' ' + item.declaration : ''),
          }))
          if (!parsed.components.length && !unsupported.length) unsupported.push({ token: path, reason: 'No component class rules were found.' })
          reviewed.push({ file: { name, size: entry.size }, mode: 'shared',
            result: { foundations: emptyFoundationGroups(), skipped: unsupported.length, unsupported,
              cssComponents: parsed.components, cssVariables: parsed.variables } })
        } else if (/\.svg$/i.test(path) && !manifestInvalid) {
          const target = artwork.get(path)
          try {
            if (entry.size > 1024 * 1024) throw new Error('SVGs must be 1 MB or smaller.')
            const svg = await entry.text()
            const icon = target?.logo ? undefined : target?.icon ?? normaliseIconName(entry.name)
            const clean = target?.logo ? undefined : safeIcon(svg)
            if (target?.logo) parseLogoSvg(svg)
            else if (!icon || !clean) throw new Error('Upload a supported SVG drawing, or assign a logo slot in the bundle manifest.')
            reviewed.push({ file: { name, size: entry.size }, mode: 'shared',
              artwork: { path, file: entry, ...(icon && { icon }), ...(target?.logo && { logo: target.logo }) },
              result: { foundations: { ...emptyFoundationGroups(), ...(icon && clean && { icons: { [icon]: clean } }) }, skipped: 0, unsupported: [] } })
          } catch (error) {
            findings.push({ token: path, reason: error instanceof Error ? error.message : 'Could not read this SVG.' })
          }
        }
      }
      if (findings.length || expected.length) reviewed.push({ file, mode: 'shared', result: {
        foundations: emptyFoundationGroups(), skipped: findings.length, unsupported: findings,
        expectedAssets: manifestInvalid ? [] : expected,
      } })
      else if (isZip && ![...entries.keys()].some(path => /\.(json|svg|css)$/i.test(path) && path !== 'polaris-import.json')) {
        errors.push(`${file.name} — Add JSON tokens, a CSS stylesheet, or SVG artwork to this ZIP.`)
      }
    } catch (error) {
      if (!signal.aborted) errors.push(`${file.name} — ${error instanceof Error ? error.message : 'Could not read this file.'}`)
    }
  }
  return { reviewed, errors }
}

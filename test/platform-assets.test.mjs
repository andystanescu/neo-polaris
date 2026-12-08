import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import ts from 'typescript'

const root = new URL('../', import.meta.url)
const platformModules = ['login.tsx', 'floating-navigation.tsx', 'page-header.tsx', 'user-menu.tsx']

function runtimeImports(url) {
  const source = ts.createSourceFile(fileURLToPath(url), readFileSync(url, 'utf8'), ts.ScriptTarget.Latest, true)
  return source.statements.flatMap(node => {
    if (ts.isImportDeclaration(node) && node.importClause?.isTypeOnly) return []
    if (ts.isExportDeclaration(node) && node.isTypeOnly) return []
    if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node))) return []
    return node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) ? [node.moduleSpecifier.text] : []
  })
}

test('platform controls have no runtime dependency on workspace assets or their persistence', () => {
  const pending = platformModules.map(file => new URL('src/app/' + file, root))
  const visited = new Set()
  for (const url of pending) {
    if (visited.has(url.href)) continue
    visited.add(url.href)
    for (const specifier of runtimeImports(url)) {
      if (!specifier.startsWith('.')) continue
      const dependency = new URL(specifier, url)
      assert.ok(dependency.pathname.startsWith(new URL('src/app/', root).pathname),
        `${fileURLToPath(url)} imports a design-system dependency: ${specifier}`)
      assert.ok(!dependency.pathname.endsWith('/preview-session.ts') && !dependency.pathname.endsWith('/logo-artwork.tsx'),
        `${fileURLToPath(url)} imports workspace assets or persistence: ${specifier}`)
      if (/\.[cm]?tsx?$/.test(dependency.pathname)) pending.push(dependency)
    }
  }
})

test('Polaris supplies its own favicon and does not integrate workspace branding at startup', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const [, icon] = /<link\b[^>]*rel="icon"[^>]*href="([^"]+)"/.exec(html) ?? []
  assert.equal(icon, '/src/app/assets/login-compass.svg')
  assert.match(readFileSync(new URL(icon.slice(1), root), 'utf8'), /<svg\b/)
  const entry = new URL('src/app/main.tsx', root)
  assert.ok(runtimeImports(entry).every(path => !/branding|logo-artwork|foundation-publication/.test(path)))
})

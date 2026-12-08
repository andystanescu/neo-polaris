import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import { figmaImportPlugin } from './scripts/figma-import.mjs'

const majorRelease = 0
const phaseVersion = 1
const completedFeatures = []
const repository = fileURLToPath(new URL('.', import.meta.url))

function git(...args) {
  return execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trim()
}

if (git('rev-parse', '--is-shallow-repository') === 'true') {
  throw new Error('Fetch the full Git history to calculate the Polaris version.')
}

const commitCount = git('rev-list', '--count', 'HEAD').padStart(4, '0')
const polarisVersion = [majorRelease, completedFeatures.length, phaseVersion, commitCount].join('.')

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/neo-polaris/' : '/',
  plugins: mode === 'pages' ? []
    : [figmaImportPlugin(process.env.FIGMA_ACCESS_TOKEN ?? loadEnv(mode, repository, 'FIGMA_').FIGMA_ACCESS_TOKEN)],
  define: { __POLARIS_VERSION__: JSON.stringify(polarisVersion) },
}))

import { createServer } from 'vite'
import { listRegionOptions, resolveComposition } from '../src/domain/composition.ts'
import { listPropertyTokenOptions } from '../src/domain/project.ts'
import { phaseOneEntries, phaseOneProject } from '../src/fixtures/phase-one.ts'

const { component, pattern, layout } = phaseOneEntries
const preview = {
  project: 'Polaris by ConScept',
  preview: 'Phase 1 composition data',
  availableOptions: {
    componentFill: listPropertyTokenOptions(phaseOneProject, component, 'fill'),
    patternAction: listRegionOptions(phaseOneProject, pattern, 'primary-action'),
    layoutContent: listRegionOptions(phaseOneProject, layout, 'content'),
  },
  composition: resolveComposition(phaseOneProject, layout),
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  plugins: [{
    name: 'polaris-phase-one-data',
    configureServer({ middlewares }) {
      middlewares.use('/phase-one.json', (_request, response) => {
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        response.end(JSON.stringify(preview, null, 2))
      })
    },
  }],
})

await server.listen()
server.printUrls()

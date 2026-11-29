import { parseFigmaLink } from '../src/domain/figma-link.ts'

async function readFigma(path, token, signal) {
  return fetch('https://api.figma.com/v1/files/' + path, {
    headers: { 'X-Figma-Token': token }, signal, redirect: 'error',
  })
}

export function figmaImportPlugin(token) {
  return {
    name: 'polaris-figma-import',
    configureServer({ middlewares }) {
      middlewares.use('/api/import/figma', async (request, response) => {
        function send(status, payload) {
          response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
          response.end(JSON.stringify(payload))
        }
        if (request.method !== 'POST' || request.headers.origin !== 'http://' + request.headers.host ||
          request.headers['sec-fetch-site'] === 'cross-site' || request.headers['content-type'] !== 'application/json') {
          return send(403, { error: 'Open the import from the local Polaris preview.' })
        }
        let source
        try {
          let body = ''
          for await (const part of request) {
            body += part
            if (body.length > 8192) return send(413, { error: 'This Figma link is too long.' })
          }
          source = parseFigmaLink(JSON.parse(body).url)
        } catch {
          return send(400, { error: 'Enter a Figma design file or component link.' })
        }

        if (!token) return send(503, { error: 'Set FIGMA_ACCESS_TOKEN on the Polaris preview server, then restart it.' })
        const { key, nodeId } = source
        const signal = AbortSignal.timeout(30000)
        try {
          const filePath = nodeId ? key + '/nodes?ids=' + encodeURIComponent(nodeId) : key
          const result = await readFigma(filePath, token, signal)
          if (!result.ok) {
            const message = result.status === 429 ? 'Figma has rate limited the import. Try again later.'
              : [401,403,404].includes(result.status) ? 'Figma could not open this source. Check the link, token scopes and file access.'
              : 'Figma could not read the file. Try again.'
            return send(502, { error: message })
          }
          const file = await result.json()
          if (nodeId && !file.nodes?.[nodeId]?.document) return send(404, { error: 'Figma did not return the selected node.' })
          let variables
          let variableWarning
          try {
            const variableResult = await readFigma(key + '/variables/local', token, signal)
            if (variableResult.ok) variables = (await variableResult.json()).meta
          } catch { /* File import still works when the Variables API is unavailable. */ }
          if (!variables) variableWarning = 'Figma did not provide variable definitions. Check plan access and file_variables:read. Node styles and literal values are still available.'
          return send(200, { source, file, variables, variableWarning })
        } catch {
          return send(502, { error: 'Could not reach Figma. Check your connection and try again.' })
        }
      })
    },
  }
}

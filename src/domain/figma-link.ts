export function parseFigmaLink(input: string) {
  const url = new URL(input.trim())
  const match = /^\/(?:design|file|proto)\/([A-Za-z0-9]+)(?:\/|$)/.exec(url.pathname)
  const nodeId = url.searchParams.get('node-id')?.replace('-', ':')
  if (url.protocol !== 'https:' || !['figma.com', 'www.figma.com'].includes(url.host) || url.username || url.password
    || !match?.[1] || (nodeId && !/^\d+:\d+$/.test(nodeId))) {
    throw new Error('Enter a Figma design file or component link.')
  }
  return { key: match[1], nodeId }
}

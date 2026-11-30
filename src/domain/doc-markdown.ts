export function markdownText(value: string | number) {
  return String(value).replace(/\s*\r?\n\s*/g, ' ').replace(/[\\`*_{}\[\]<>|#]/g, '\\$&')
}

export function markdownTable(headers: readonly string[], rows: readonly (readonly (string | number)[])[]) {
  const line = (cells: readonly (string | number)[]) => '| ' + cells.map(markdownText).join(' | ') + ' |'
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n')
}

export function markdownLinks(links: readonly { label: string; href: string }[]) {
  return links.map(({ label, href }) => `- [${markdownText(label)}](${href})`).join('\n')
}

type MarkdownSection = {
  title: string
  blocks: readonly { label: string; markdown: string }[]
}

export function documentationMarkdown(name: string, sections: readonly MarkdownSection[]) {
  const lines = ['# ' + markdownText(name)]
  for (const { title, blocks } of sections) {
    const filled = blocks.filter(block => block.markdown.trim())
    if (!filled.length) continue
    lines.push('## ' + markdownText(title))
    for (const block of filled) lines.push('### ' + markdownText(block.label), block.markdown.trim())
  }
  return lines.join('\n\n') + '\n'
}

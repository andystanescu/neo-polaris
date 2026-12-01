import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const components: Components = {
  table: ({ node: _node, ...props }) => <div className="doc-table-wrap"><table className="doc-data-table" {...props} /></div>,
  h1: 'h4',
  h2: 'h5',
  h3: 'h6',
  h4: 'h6',
  h5: 'h6',
}

export default function DocMarkdownPreview({ text }: { text: string }) {
  return <div className="doc-markdown"><Markdown skipHtml remarkPlugins={[remarkGfm]} components={components}>{text}</Markdown></div>
}

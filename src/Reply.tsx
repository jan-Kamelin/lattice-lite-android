import { useState, memo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Source } from './chat'
import { ArrowUpRight, Check, Copy, Globe, RotateCw } from 'lucide-react'

export const Reply = memo(function Reply({
  text,
  author,
  sources,
  retry,
  busy,
}: {
  text: string
  author?: string
  sources?: Source[]
  retry?: () => void
  busy: boolean
}) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this reply', text)
    }
  }
  return (
    <div className="reply">
      <img src="./mark.svg" alt="" />
      <div className="markdown">
        <div className="author">{author || 'Lattice Lite'}</div>
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            img: ({ alt }) => <span>{alt}</span>,
            a: ({ href, children }) =>
              sources ? (
                <span>{children}</span>
              ) : (
                <a href={href} target="_blank" rel="noreferrer">
                  {children}
                </a>
              ),
          }}
        >
          {text}
        </Markdown>
        {!!sources?.length && (
          <div className="web-sources">
            <div className="web-label">
              <Globe size={15} /> Sources <span>via Exa</span>
            </div>
            {sources.map((source, i) => (
              <div key={source.url}>
                <a href={source.url} rel="noreferrer">
                  <b>{i + 1}</b>
                  <span>
                    <small>{new URL(source.url).hostname}</small>
                    {source.title}
                  </span>
                  <ArrowUpRight size={16} />
                </a>
                <details>
                  <summary>Excerpt</summary>
                  {source.snippet}
                </details>
              </div>
            ))}
          </div>
        )}
        {!busy && (
          <div className="actions">
            <button
              aria-label={copied ? 'Copied' : 'Copy response'}
              title="Copy response"
              onClick={copy}
            >
              {copied ? <Check /> : <Copy />}
            </button>
            {retry && (
              <button aria-label={sources ? 'Search again with Exa' : 'Regenerate'} onClick={retry}>
                <RotateCw /> {sources && 'Search again with Exa'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
})

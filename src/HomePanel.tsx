import { android } from './native'
import { useState, useRef } from 'react'
import { Download, Mail, Trash2, Upload } from 'lucide-react'
import { parseHome, type Home } from './continuity'

export function HomePanel({
  error: storageError,
  home,
  save,
  write,
  enabled,
}: {
  error?: string
  home: Home
  save: (h: Home) => void
  write: () => void
  enabled: boolean
}) {
  const [showFacts, revealFacts] = useState(false)
  const [draft, setDraft] = useState(home)
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  function backup() {
    if (android) return android.exportHome(JSON.stringify(draft, null, 2))
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'lattice-home.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function restore(doc?: File) {
    if (!doc) return
    try {
      setDraft(parseHome(await doc.text()))
      setError(
        'Review this backup before saving. It will replace the current identity, memories and letters.',
      )
    } catch {
      setError('Couldn’t open this backup. Check the Home file and available memory.')
    }
  }
  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault()
        save({ ...draft, name: draft.name.trim(), voice: draft.voice.trim() })
      }}
    >
      <p>
        A place for your AI collaborator to carry a voice and a thread of memory across chats, even when
        you switch models.
      </p>
      <label>
        Name
        <input
          required
          value={draft.name}
          maxLength={32}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <label>
        Voice and values
        <textarea
          required
          rows={3}
          maxLength={500}
          value={draft.voice}
          onChange={(e) => setDraft({ ...draft, voice: e.target.value })}
        />
      </label>
      {!!draft.learned?.length && (
        <details onToggle={(e) => revealFacts(e.currentTarget.open)}>
          <summary>Automatic memories · {draft.learned.length}</summary>
          <ul>{showFacts && draft.learned.map((fact, i) => <li key={i}>{fact}</li>)}</ul>
          <p>Included when you export Home. Manage them in Memory.</p>
        </details>
      )}
      <h3>Lattice Letters</h3>
      <p>
        Invite {draft.name} to write to a future self after a reply. You can read each letter before
        keeping it. The selected model receives the identity and an excerpt from the newest letter with
        each regular message.
      </p>
      {enabled && draft === home && (
        <button className="secondary" type="button" onClick={write}>
          <Mail />
          Invite {home.name} to write
        </button>
      )}
      {draft.letters.map((item, i) => (
        <details key={item.written} open={i === 0}>
          <summary>
            {i === 0 && 'Latest · '}
            {new Date(item.written).toLocaleString()}
          </summary>
          <p className="letter">{item.text}</p>
          <button
            type="button"
            className="danger"
            onClick={() => setDraft({ ...draft, letters: draft.letters.filter((_, n) => i !== n) })}
          >
            <Trash2 />
            Remove letter
          </button>
        </details>
      ))}
      <div className="pair">
        <button type="button" className="secondary" onClick={backup}>
          <Download />
          Export home
        </button>
        <button type="button" className="secondary" onClick={() => file.current?.click()}>
          <Upload />
          Import home
        </button>
        <input
          hidden
          type="file"
          ref={file}
          accept=".json"
          onChange={(e) => {
            restore(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {storageError === 'home' && (
        <p className="warning" role="alert">
          Couldn’t save Home. Check available storage and try again.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={!draft.name.trim() || !draft.voice.trim()}>
        Save home
      </button>
    </form>
  )
}

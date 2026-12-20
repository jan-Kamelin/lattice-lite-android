import { useState } from 'react'
import { android } from './native'
import { Trash2 } from 'lucide-react'
import { memoryLimit } from './memory'

export function MemoryPanel({
  current,
  shared,
  learned,
  enabled,
  save,
}: {
  current: string
  shared: string
  learned: string[]
  enabled: boolean
  save: (current: string, shared: string, enabled: boolean, learned: string[]) => void
}) {
  const [notes, setNotes] = useState(current)
  const [common, setCommon] = useState(shared)
  const [active, setActive] = useState(enabled)
  const [facts, setFacts] = useState(learned)
  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault()
        save(notes.trim(), common.trim(), active, facts)
      }}
    >
      {android && (
        <section className="auto-settings">
          <label>
            Automatic memory
            <input
              type="checkbox"
              role="switch"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
          </label>
          <p>
            {active
              ? 'Keep useful details from regular chats on this phone, like names, interests and ongoing projects.'
              : 'Automatic memories are paused. Saved details stay here until you remove them or turn memory back on.'}
          </p>
          {facts.length > 0 && (
            <>
              <div className="facts-head">
                <strong>Saved across chats · {facts.length}</strong>
                <button type="button" className="danger" onClick={() => setFacts([])}>
                  Clear all
                </button>
              </div>
              <ul>
                {facts.map((fact, i) => (
                  <li key={i}>
                    <span>{fact}</span>
                    <button
                      type="button"
                      className="icon"
                      aria-label={'Forget ' + fact}
                      onClick={() => setFacts(facts.filter((_, n) => n !== i))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <p>
        Each regular chat uses its recent messages and can recall relevant older ones. Temporary chats
        skip saved memory.
      </p>
      <label>
        This chat
        <textarea
          rows={4}
          maxLength={memoryLimit}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Things to remember in this conversation…"
        />
      </label>
      <p>Start a message with “Remember that…” to add a note here. Edit or clear notes any time.</p>
      <label>
        Across chats
        <textarea
          rows={4}
          maxLength={memoryLimit}
          value={common}
          onChange={(e) => setCommon(e.target.value)}
          placeholder="Preferences, ongoing projects, names…"
        />
      </label>
      <p>
        These notes are part of Home. Your selected model receives them in every regular conversation.
      </p>
      <button className="primary save-memory">Save memory</button>
    </form>
  )
}

import { useState } from 'react'
import { android } from './native'
import { History, Plus, Search, Trash2 } from 'lucide-react'
import { addFacts, pastSuggestions } from './automatic'
import type { Chat } from './chat'

export function MemoryPanel({
  current,
  shared,
  learned,
  enabled,
  save,
  history,
  error,
}: {
  current: string
  shared: string
  learned: string[]
  enabled: boolean
  history: Chat[]
  error?: string
  save: (current: string, shared: string, enabled: boolean, learned: string[]) => void
}) {
  const [notes, setNotes] = useState(current)
  const [common, setCommon] = useState(shared)
  const [active, setActive] = useState(enabled)
  const [facts, setFacts] = useState(learned)
  const [query, search] = useState('')
  const [limit, show] = useState(25)
  const [review, setReview] = useState<string[]>()
  const matches = (review ?? facts).filter((fact) =>
    fact.toLowerCase().includes(query.trim().toLowerCase()),
  )
  function switchList(items?: string[]) {
    search('')
    show(25)
    setReview(items)
  }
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
              onChange={(e) => {
                setActive(e.target.checked)
                switchList()
              }}
            />
          </label>
          <p>
            {active
              ? 'Keep details from regular text and voice chats on this phone. Older memories stay until you change or remove them.'
              : 'Automatic saving and recall are paused. Your saved details stay on this phone.'}
          </p>
          <div className="facts-head">
            <strong>Saved across chats · {facts.length}</strong>
            {!!facts.length && !review && (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setFacts([])
                  switchList()
                }}
              >
                Clear all
              </button>
            )}
          </div>
          {active && history.length > 0 && (
            <button
              type="button"
              className="past-review"
              onClick={() => switchList(review ? undefined : pastSuggestions(history, facts))}
            >
              <History size={16} />
              {review ? 'Back to saved memories' : 'Review past chats'}
            </button>
          )}
          {review && (
            <p className="review-tip">
              Suggestions from your own messages may include details you previously removed or wrote
              while memory was off. Tap + to keep a detail, then Save memory.
            </p>
          )}
          {(review || facts.length > 0) && (
            <>
              <div className="find-memory">
                <Search size={16} />
                <input
                  type="search"
                  aria-label="Search memories"
                  placeholder={review ? 'Search suggestions' : 'Search memories'}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    show(25)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault()
                  }}
                />
              </div>
              {!matches.length && <p>{review && !query ? 'No new suggestions.' : 'No matches.'}</p>}
              <ul className="memory-list">
                {matches.slice(0, limit).map((fact, i) => (
                  <li key={i}>
                    <span>{fact}</span>
                    {review ? (
                      <button
                        type="button"
                        className="icon"
                        aria-label={'Keep ' + fact}
                        onClick={() => {
                          setFacts(addFacts(facts, [fact]))
                          setReview(review.filter((s) => s !== fact))
                        }}
                      >
                        <Plus size={18} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="icon"
                        aria-label={'Forget ' + fact}
                        onClick={() => setFacts(facts.filter((s) => s !== fact))}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {matches.length > limit && (
                <button type="button" className="past-review" onClick={() => show(limit + 25)}>
                  Show more · {matches.length - limit} left
                </button>
              )}
            </>
          )}
        </section>
      )}
      <label>
        This chat
        <textarea
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Things to remember in this conversation…"
        />
      </label>
      <p>Start a message with “Remember that…” to add a note just for this chat.</p>
      <label>
        Across chats
        <textarea
          rows={4}
          value={common}
          onChange={(e) => setCommon(e.target.value)}
          placeholder="Preferences, ongoing projects, names…"
        />
      </label>
      <p>
        Long notes stay in full. Each reply uses the parts that fit the topic. Temporary chats skip saved
        memory.
      </p>
      {(error === 'home' || error === 'history') && (
        <p className="warning" role="alert">
          Couldn’t save all changes. Check free space and try again.
        </p>
      )}
      <button className="primary save-memory">Save memory</button>
    </form>
  )
}

import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Brain,
  ChevronDown,
  CodeXml,
  Download,
  Ellipsis,
  FileText,
  Globe,
  House,
  Lightbulb,
  Mail,
  MessageCircleDashed,
  Moon,
  PanelLeft,
  PenLine,
  Plus,
  Search,
  Settings2,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import {
  context,
  providers,
  requestChat,
  type Chat,
  type Connection,
  type Message,
  type Source,
  webSources,
} from './chat'
import { identity, initialHome, letterRequest } from './continuity'
import { Settings } from './Settings'
import { HomePanel } from './HomePanel'
import { VoiceChat } from './VoiceChat'
import { Composer } from './Composer'
import { Reply } from './Reply'
import { Wave } from './Wave'
import './style.css'
import { Preferences } from './Preferences'
import { useTrust } from './useTrust'
import { Gemma } from './Gemma'
import { MemoryPanel } from './MemoryPanel'
import { remember, withMemory } from './memory'
import { addFacts, candidates, recentSubject, reviewPrompt } from './automatic'
import { read, write, storageWarnings } from './storage'
import { android, device, nativeChat, reviewStatement } from './native'

const ideas = [
  { icon: Lightbulb, label: 'Brainstorm', prompt: 'Let’s brainstorm a few ideas for ' },
  { icon: PenLine, label: 'Write', prompt: 'Let’s write a short piece together about ' },
  { icon: CodeXml, label: 'Code', prompt: 'Help me build a small program that ' },
  { icon: BookOpen, label: 'Learn', prompt: 'Walk me through the basics of ' },
]
const narrow = window.matchMedia('(max-width: 760px)')
const fresh = (): Chat => ({ id: crypto.randomUUID(), title: '', messages: [] })
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <div className="modal-head">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function App() {
  const [collapsed, collapse] = useState(false)
  const [drawer, openDrawer] = useState(false)
  const [dark, setDark] = useState(() => read('dark', false))
  const [modelLabel, setLabel] = useState(() => {
    if (!android) return ''
    const state = device()
    return state.models.find((m) => m.id === state.active)?.label || ''
  })
  const [panel, show] = useState<
    'memory' | 'home' | 'settings' | 'models' | 'search' | 'edit' | 'letter' | 'voice' | null
  >(null)
  const [query, search] = useState('')
  const [edit, setEdit] = useState<Chat>()
  const [history, setHistory] = useState(() => read<Chat[]>('history', []))
  const [chat, setChat] = useState<Chat>(() => {
    const id = android?.initialChat?.()
    return history.find((item) => item.id === id) ?? fresh()
  })
  const [temporary, setTemporary] = useState(false)
  const relationship = useTrust(!!android && !!modelLabel && !temporary)
  const [fontSize, setFontSize] = useState(() => read('fontSize', 16))
  const returnToSettings = useRef(false)
  const [home, setHome] = useState(() => read('home', initialHome))
  const [config, configure] = useState<Connection>(() =>
    read('connection', {
      provider: 'browser',
      model: providers.browser.model,
      key: '',
    }),
  )
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  const [error, fail] = useState('')
  const [storageError, storageFail] = useState<string | undefined>(() => [...storageWarnings][0])
  const [answer, stream] = useState('')
  const [download, askDownload] = useState(false)
  const [letter, setLetter] = useState('')
  const [webAllowed, allowWeb] = useState(() => !!android && read('webAllowed', true))
  const [liveSources, updateSources] = useState<Source[]>()
  const [autoEnabled, setAutoEnabled] = useState(() => read('autoEnabled', true))
  const [beforeLearning, setBeforeLearning] = useState<string[] | null>(null)
  const automatic = !!android && autoEnabled && !temporary
  const [recalled, setRecalled] = useState<string[]>([])
  const [remembered, setRemembered] = useState(false)
  const job = useRef<AbortController | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const busy = !!status
  const local = config.provider === 'browser'
  const cloud = !!providers[config.provider].keys
  const author = temporary ? undefined : home.name
  const last = chat.messages.at(-1)
  const empty = !last
  const canWrite = !temporary && last?.role === 'assistant' && !busy

  function save(key: string, data: unknown) {
    try {
      write(key, data)
      if (key === storageError) storageFail([...storageWarnings][0])
      return true
    } catch {
      storageWarnings.add(key)
      storageFail(key)
      return false
    }
  }
  function updateHistory(next: Chat[]) {
    setHistory(next)
    return save('history', next)
  }
  function record(next: Chat) {
    setChat(next)
    return temporary || updateHistory([next, ...history.filter((h) => h.id !== next.id)])
  }
  function switchChat(next = fresh(), temp = false) {
    if (busy) return
    setChat(next)
    setRecalled([])
    setTemporary(temp)
    setBeforeLearning(null)
    setRemembered(false)
    openDrawer(false)
    show(null)
    fail('')
    askDownload(false)
    setDraft('')
    following.current = true
  }
  function close() {
    if (panel === 'voice') job.current?.abort()
    if (panel === 'letter') {
      job.current?.abort()
      fail('')
      askDownload(false)
      setLetter('')
    }
    show(returnToSettings.current ? 'settings' : null)
    returnToSettings.current = false
  }
  function settings() {
    if (!busy) {
      askDownload(false)
      show('settings')
    }
  }
  function retry() {
    const messages = last?.role === 'assistant' ? chat.messages.slice(0, -1) : chat.messages
    generate(messages, webSources(last?.sources) ? 'web' : 'reply')
  }

  async function generate(
    messages: Message[],
    mode: 'reply' | 'web' | 'letter' | 'voice' = 'reply',
    approved = false,
  ) {
    if (job.current) return
    const web = mode === 'web'
    if (web && (!webAllowed || messages.at(-1)?.file || !messages.at(-1)?.web)) return
    const refreshing = web && messages.length < chat.messages.length
    const writing = mode === 'letter'
    const incoming = !writing && messages.length > chat.messages.length ? messages.at(-1) : undefined
    const original = home.learned ?? []
    const { direct, review } =
      automatic && incoming
        ? candidates(incoming, recentSubject(chat.messages, original))
        : { direct: [], review: '' }
    const facts = addFacts(original, direct)
    function learn(learned: string[]) {
      if (learned === original) return
      const updated = { ...home, learned }
      if (save('home', updated)) {
        setHome(updated)
        setBeforeLearning(original)
      }
    }
    if (!writing) setBeforeLearning(null)
    learn(facts)
    const previous = chat.memory ?? ''
    const memory =
      temporary || writing || messages.length <= chat.messages.length
        ? previous
        : remember(previous, messages.at(-1)!.content)
    if (!writing) setRemembered(memory !== previous)
    const next = {
      ...chat,
      messages,
      memory,
      title: (chat.messages.length ? chat.title : '') || messages[0].content.slice(0, 64),
    }
    const controller = new AbortController()
    const { signal } = controller
    job.current = controller
    following.current = true
    fail('')
    askDownload(false)
    if (writing) {
      setLetter('')
      openDrawer(false)
      returnToSettings.current = false
      show('letter')
    } else if (refreshing) {
      // Keep the previous answer on disk until the replacement succeeds.
      setChat(next)
    } else record(next)
    setStatus(web ? 'Searching the web with Exa…' : 'Thinking…')
    let sources: Source[] | undefined
    if (!writing) setRecalled([])
    let result = ''
    let replyToken = ''
    const append = (delta: string) => {
      if (signal.aborted) return
      result += delta
      if (writing) setLetter(result)
      else stream(result)
    }
    try {
      const trust =
        android && !temporary && !writing
          ? relationship.prepare(messages.at(-1)!.content, messages.slice(0, -1))
          : null
      let guidance = trust?.context ?? ''
      if (mode === 'voice')
        guidance +=
          '\nThis is a spoken conversation. Answer in one or two short sentences in plain English, without Markdown.'
      const turns = context(
        writing ? [...messages, letterRequest] : messages,
        local ? 6500 : 24000,
        withMemory(
          temporary ? undefined : { ...home, learned: facts },
          next,
          messages,
          automatic,
          guidance,
          writing ? undefined : setRecalled,
        ),
      )
      if (android) {
        // Last resort for token-heavy text. Preserve voice and trust guidance.
        const compact = identity(temporary ? undefined : { ...home, letters: [] }).content + guidance
        const system = { ...turns[0], compact }
        replyToken = await nativeChat(
          [system, ...turns.slice(1).slice(-24)],
          signal,
          append,
          mode,
          (web || mode === 'reply') && !temporary ? next.id : '',
          (hits) => {
            sources = hits
            updateSources(hits)
            setStatus(hits.length ? 'Reading sources on your phone…' : 'Thinking…')
          },
        )
        if (trust && incoming && result.trim() && !signal.aborted) {
          if (memory !== previous) relationship.contribution('save')
          await relationship.exchanged(mode === 'voice', trust.change, signal, setStatus)
        }
        if (review && result.trim() && !signal.aborted && !facts.includes(review)) {
          setStatus('Checking memory…')
          if (await reviewStatement(reviewPrompt(review), signal)) learn(addFacts(facts, [review]))
        }
      } else if (local) {
        const engine = await import('./browser')
        if (!approved && !(await engine.cached()) && !signal.aborted) {
          askDownload(true)
          return
        }
        await engine.browserChat(turns, signal, setStatus, append)
      } else {
        await requestChat(config, turns, signal, append)
      }
      if (!result.trim()) throw new Error('No reply received. Try again or choose a different model.')
      if (mode === 'voice' && !signal.aborted) return result
    } catch (err) {
      if (mode === 'voice' && !signal.aborted) throw err
      if (!signal.aborted) fail(err instanceof Error ? err.message : 'Unable to generate a response.')
    } finally {
      if (refreshing && (signal.aborted || !result.trim())) setChat(chat)
      else if (result.trim() && !writing)
        record({
          ...next,
          messages: [...messages, { role: 'assistant', content: result, author, sources }],
        })
      updateSources(undefined)
      if (replyToken && (mode === 'reply' || web)) android?.replyStored(replyToken)
      if (writing && signal.aborted) setLetter('')
      stream('')
      setStatus('')
      job.current = null
    }
  }

  useLayoutEffect(() => {
    if (following.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [answer, chat, status, download, error])
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.key === 'Escape' && !panel) openDrawer(false)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !panel && !busy) {
        e.preventDefault()
        search('')
        show('search')
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [panel, busy])

  useEffect(() => android?.theme(dark), [dark])
  useEffect(() => {
    if (!android || !modelLabel || panel === 'settings' || panel === 'models') return
    window.latticeBack = () => {
      if (panel) close()
      else if (drawer) openDrawer(false)
      else if (!empty && !busy) switchChat()
      else return false
      return true
    }
    return () => {
      delete window.latticeBack
    }
  })
  if (android && modelLabel && panel === 'settings')
    return (
      <div className={'app ' + (dark ? 'dark' : '')}>
        <Preferences
          name={home.name}
          temporary={temporary}
          relationship={relationship}
          dark={dark}
          fontSize={fontSize}
          webAllowed={webAllowed}
          setWebAllowed={(enabled) => {
            if (save('webAllowed', enabled)) allowWeb(enabled)
          }}
          automatic={autoEnabled}
          facts={home.learned?.length ?? 0}
          setSize={(size) => {
            if (save('fontSize', size)) setFontSize(size)
          }}
          setDark={(value) => {
            if (save('dark', value)) setDark(value)
          }}
          setAutomatic={(value) => {
            if (save('autoEnabled', value)) {
              setAutoEnabled(value)
              setRecalled([])
            }
          }}
          open={(target) => {
            returnToSettings.current = true
            show(target)
          }}
          close={() => {
            show(null)
            openDrawer(false)
          }}
        />
      </div>
    )
  if (android && (!modelLabel || panel === 'models'))
    return (
      <div className={'app ' + (dark ? 'dark' : '')}>
        <Gemma
          finish={(label) => {
            setLabel(label)
            close()
            openDrawer(false)
            fail('')
          }}
        />
      </div>
    )
  const request = download && (
    <div className="notice">
      <strong>Run Qwen on this device</strong>
      <p>
        Download the 491 MB model from Hugging Face. It stays in your browser for future chats. Messages
        stay on this device.
      </p>
      <div className="pair">
        <button
          className="primary"
          onClick={() => generate(chat.messages, panel === 'letter' ? 'letter' : 'reply', true)}
        >
          <Download />
          Download
        </button>
        <button className="secondary" onClick={settings}>
          Other models
        </button>
      </div>
    </div>
  )
  const openMenu = () => (narrow.matches ? openDrawer(!drawer) : collapse(!collapsed))
  return (
    <div
      style={android ? ({ '--chat-size': fontSize + 'px' } as React.CSSProperties) : undefined}
      className={`app ${dark ? 'dark' : ''} ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer' : ''}`}
    >
      {drawer && (
        <button aria-label="Close navigation" className="overlay" onClick={() => openDrawer(false)} />
      )}
      <aside>
        <div className="brand">
          <img src="./mark.svg" alt="" />
          Lattice Lite
          <button className="icon" aria-label="Close sidebar" onClick={openMenu}>
            <PanelLeft />
          </button>
        </div>
        <nav>
          <button className="new" disabled={busy} onClick={() => switchChat()}>
            <Plus />
            New chat
          </button>
          <button
            disabled={busy}
            onClick={() => {
              search('')
              show('search')
            }}
          >
            <Search />
            Search chats
          </button>
          <button disabled={busy || temporary} onClick={() => show('home')}>
            <House />
            <span>{home.name}’s home</span>
          </button>
        </nav>
        <h3>Recent chats</h3>
        <div className="history">
          {!history.length && <p>No conversations yet</p>}
          {history.map((h) => (
            <div key={h.id} className={chat.id === h.id ? 'selected' : ''}>
              <button disabled={busy} onClick={() => switchChat(h)}>
                <span>{h.title}</span>
              </button>
              <button
                disabled={busy}
                aria-label="Chat options"
                onClick={() => {
                  setEdit(h)
                  show('edit')
                }}
              >
                <Ellipsis />
              </button>
            </div>
          ))}
        </div>
        <button className="prefs" disabled={busy} onClick={settings}>
          <Settings2 />
          Settings
        </button>
      </aside>
      <main>
        <header>
          <button aria-label="Open sidebar" className="icon expand" onClick={openMenu}>
            <PanelLeft />
          </button>
          <button className="model" disabled={busy} onClick={android ? () => show('models') : settings}>
            <span>{android ? 'Gemma 3 ' + modelLabel : config.model}</span>
            <small>{local ? 'Local' : providers[config.provider].name}</small>
            <ChevronDown size={16} />
          </button>
          {!temporary && (
            <button
              className="icon"
              aria-label="Memory"
              title="Memory"
              disabled={busy}
              onClick={() => show('memory')}
            >
              <Brain />
            </button>
          )}
          <button
            className="icon"
            title="Temporary chat"
            aria-label="Temporary chat"
            aria-pressed={temporary}
            disabled={busy}
            onClick={() => switchChat(fresh(), !temporary)}
          >
            <MessageCircleDashed />
          </button>
          <button
            className="icon"
            aria-label="Toggle theme"
            title="Toggle theme"
            onClick={() => {
              setDark(!dark)
              save('dark', !dark)
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        {storageError && (
          <p role="alert" className="warning">
            Couldn’t read or save {storageError}. Check free space and reopen the app. Recent changes may
            be lost.
          </p>
        )}
        <div className={empty ? 'stage welcome' : 'stage'}>
          {empty && (
            <div className="intro">
              <Wave />
              <h1>{temporary ? 'Temporary chat' : 'What shall we explore?'}</h1>
              {temporary && <p>This chat won’t use your home or appear in history.</p>}
              {!temporary && home.letters.length > 0 && (
                <button className="latest" onClick={() => show('home')}>
                  <Mail />
                  Read {home.name}’s latest letter
                </button>
              )}
            </div>
          )}
          {!empty && (
            <div
              className="transcript"
              ref={scroll}
              onScroll={(e) => {
                const el = e.currentTarget
                following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
              }}
            >
              <div className="thread">
                {chat.messages.map((m, i) =>
                  m.role === 'user' ? (
                    <div className="bubble" key={i}>
                      {m.web && (
                        <div className="web-label">
                          <Globe size={14} /> Web search
                        </div>
                      )}
                      {m.file && (
                        <details>
                          <summary>
                            <FileText />
                            {m.file.name}
                          </summary>
                          {m.file.text}
                        </details>
                      )}
                      {m.content}
                    </div>
                  ) : (
                    <Reply
                      key={i}
                      text={m.content}
                      author={m.author}
                      busy={busy}
                      sources={m.sources}
                      retry={
                        i === chat.messages.length - 1 && (!webSources(m.sources) || webAllowed)
                          ? retry
                          : undefined
                      }
                    />
                  ),
                )}
                {panel !== 'letter' && (
                  <>
                    {answer ? (
                      <Reply text={answer} author={author} sources={liveSources} busy />
                    ) : (
                      status && (
                        <div role="status" className="status">
                          {status}
                        </div>
                      )
                    )}
                    {(status === 'Checking memory…' || status === 'Reflecting on our chats…') && (
                      <small role="status" className="status">
                        {status}
                      </small>
                    )}
                    {automatic &&
                      !busy &&
                      !beforeLearning &&
                      last?.role === 'assistant' &&
                      recalled.length > 0 && (
                        <details className="recall-details" key={chat.messages.length}>
                          <summary>
                            <Brain size={15} /> Saved details for this reply · {recalled.length}
                          </summary>
                          <ul>
                            {recalled.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                          <button onClick={() => show('memory')}>Manage memory</button>
                        </details>
                      )}
                    {beforeLearning && !busy && automatic && (
                      <div className="learned" role="status">
                        <button onClick={() => show('memory')}>
                          <Brain />
                          Saved across chats
                        </button>
                        <button
                          onClick={() => {
                            const updated = { ...home, learned: beforeLearning }
                            if (save('home', updated)) {
                              setHome(updated)
                              setRecalled([])
                              setBeforeLearning(null)
                            }
                          }}
                        >
                          Undo
                        </button>
                      </div>
                    )}
                    {remembered && !busy && (
                      <button className="write" onClick={() => show('memory')}>
                        <Brain />
                        Saved to chat memory
                      </button>
                    )}
                    {request}
                    {error && (
                      <p role="alert" className="warning">
                        {error}
                      </p>
                    )}
                    {!busy && last?.role === 'user' && !download && (
                      <div className="retry-options">
                        {last.web && webAllowed && (
                          <button className="secondary" onClick={() => generate(chat.messages, 'web')}>
                            <Globe size={16} /> Retry with Exa
                          </button>
                        )}
                        <button className="secondary" onClick={retry}>
                          {last.web ? 'Answer offline' : 'Retry'}
                        </button>
                      </div>
                    )}
                    {canWrite && (
                      <button className="write" onClick={() => generate(chat.messages, 'letter')}>
                        <Mail />
                        Invite {home.name} to write a letter
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          <div className="compose-area">
            <Composer
              key={chat.id}
              onVoice={() => show('voice')}
              draft={draft}
              change={setDraft}
              busy={busy}
              webAllowed={webAllowed}
              send={(m) => generate([...chat.messages, m], m.web ? 'web' : 'reply')}
              stop={() => job.current?.abort()}
              limit={local ? 6400 : 23000}
            />
            {empty && (
              <div className="starters">
                {ideas.map(({ icon: Icon, label, prompt }) => (
                  <button
                    key={label}
                    onClick={() => {
                      setDraft(prompt)
                      document.getElementById('prompt')?.focus()
                    }}
                  >
                    <Icon />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <footer>
          {temporary ? (
            'Temporary chat · No saved history or letters'
          ) : cloud ? (
            `Messages and home context go to ${providers[config.provider].name}.`
          ) : automatic && empty ? (
            <button className="memory-link" onClick={() => show('memory')}>
              <Brain size={15} />
              Automatic memory is on
            </button>
          ) : (
            'Lattice Lite can make mistakes. Check important information.'
          )}
        </footer>
      </main>
      {panel === 'voice' && (
        <VoiceChat
          name={author || 'Gemma'}
          temporary={temporary}
          answer={answer}
          ask={(content) => generate([...chat.messages, { role: 'user', content }], 'voice')}
          close={close}
        />
      )}
      {panel === 'settings' && (
        <Modal title="Model settings" close={close}>
          <Settings
            current={config}
            save={(next) => {
              configure(next)
              save('connection', next.provider === 'ollama' ? next : null)
              close()
              openDrawer(false)
              askDownload(false)
              fail('')
            }}
          />
        </Modal>
      )}
      {panel === 'memory' && !temporary && (
        <Modal title="Memory" close={close}>
          <MemoryPanel
            error={storageError}
            history={history}
            current={chat.memory ?? ''}
            shared={home.memory ?? ''}
            enabled={autoEnabled}
            learned={home.learned ?? []}
            save={(memory, shared, enabled, learned) => {
              const updated = { ...home, memory: shared, learned }
              if (!save('home', updated)) return
              if (android) {
                save('autoEnabled', enabled)
                setAutoEnabled(enabled)
              }
              if (
                (memory && memory !== (chat.memory ?? '')) ||
                (shared && shared !== (home.memory ?? ''))
              )
                relationship.contribution('save')
              setBeforeLearning(null)
              setRecalled([])
              setHome(updated)
              const thread = { ...chat, memory }
              if (thread.messages.length || memory || thread.title) {
                if (!record({ ...thread, title: thread.title || 'New chat' })) return
              } else setChat(thread)
              setRemembered(false)
              close()
            }}
          />
        </Modal>
      )}
      {panel === 'home' && (
        <Modal title={home.name + '’s home'} close={close}>
          <HomePanel
            error={storageError}
            home={home}
            enabled={canWrite}
            write={() => generate(chat.messages, 'letter')}
            save={(next) => {
              setBeforeLearning(null)
              setRecalled([])
              if (!save('home', next)) return
              setHome(next)
              close()
            }}
          />
        </Modal>
      )}
      {panel === 'letter' && (
        <Modal title="Lattice Letter" close={close}>
          <div className="settings">
            {request}
            {storageError === 'home' && (
              <p className="warning" role="alert">
                Couldn’t save Home. Check free space and try again.
              </p>
            )}
            {letter ? <div className="letter">{letter}</div> : status && <p role="status">{status}</p>}
            {error && <p className="warning">{error}</p>}
            {!busy && letter && !error && (
              <>
                <p>
                  Keeping this letter shares relevant passages with the selected model in future regular
                  chats.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    const next = {
                      ...home,
                      letters: [{ text: letter, written: new Date().toISOString() }, ...home.letters],
                    }
                    if (!save('home', next)) return
                    setHome(next)
                    relationship.contribution('letter')
                    close()
                  }}
                >
                  Keep in home
                </button>
              </>
            )}
            <button className="secondary" onClick={close}>
              {busy ? 'Stop writing' : 'Discard'}
            </button>
          </div>
        </Modal>
      )}
      {panel === 'search' && (
        <Modal title="Search chats" close={close}>
          <input
            aria-label="Search"
            autoFocus
            placeholder="Search titles and messages"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="results">
            {history
              .filter((h) =>
                [h.title, ...h.messages.map((m) => m.content)].some((s) =>
                  s.toLowerCase().includes(query.toLowerCase()),
                ),
              )
              .map((h) => (
                <button key={h.id} onClick={() => switchChat(h)}>
                  {h.title}
                </button>
              ))}
          </div>
        </Modal>
      )}
      {panel === 'edit' && edit && (
        <Modal title="Chat options" close={close}>
          <form
            className="settings"
            onSubmit={(e) => {
              e.preventDefault()
              const next = { ...edit, title: edit.title.trim() }
              updateHistory(history.map((h) => (h.id === edit.id ? next : h)))
              if (edit.id === chat.id) setChat(next)
              close()
            }}
          >
            <label>
              Title
              <input
                maxLength={90}
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <button className="primary" disabled={!edit.title.trim()}>
              Save title
            </button>
            <button
              className="danger"
              type="button"
              onClick={() => {
                if (!confirm('Delete this conversation? Shared memories and letters in Home will stay.'))
                  return
                updateHistory(history.filter((h) => h.id !== edit.id))
                if (chat.id === edit.id) switchChat()
                close()
              }}
            >
              <Trash2 />
              Delete chat
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

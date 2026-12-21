import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  AudioLines,
  Bell,
  Brain,
  BookOpen,
  Download,
  Pause,
  ChevronRight,
  CircleCheck,
  Cpu,
  Flame,
  House,
  Globe,
  LockKeyhole,
  Mic,
  Moon,
  NotebookPen,
  ShieldCheck,
  Sprout,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { android, device, type WikiAction, type Device } from './native'
import { levels, score, type Trust } from './trust'
import type { Relationship } from './useTrust'
import './preferences.css'

type Options = {
  name: string
  relationship: Relationship
  dark: boolean
  webAllowed: boolean
  setWebAllowed: (value: boolean) => void
  automatic: boolean
  facts: number
  temporary: boolean
  fontSize: number
  setSize: (value: number) => void
  setDark: (value: boolean) => void
  setAutomatic: (value: boolean) => void
  open: (target: 'memory' | 'home' | 'models') => void
  close: () => void
}

function Row({
  icon: Icon,
  label,
  detail,
  children,
  action,
  external,
}: {
  icon: LucideIcon
  label: string
  detail?: string
  children?: ReactNode
  action?: () => void
  external?: boolean
}) {
  const content = (
    <>
      <Icon />
      <span>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </span>
      {children}
    </>
  )
  return action ? (
    <button className="pref-row" onClick={action}>
      {content}
      {external ? <ArrowUpRight /> : <ChevronRight />}
    </button>
  ) : (
    <div className="pref-row">{content}</div>
  )
}

function Switch({
  label,
  on,
  change,
}: {
  label: string
  on: boolean
  change: (value: boolean) => void
}) {
  return (
    <button
      role="switch"
      aria-label={label}
      aria-checked={on}
      className="pref-toggle"
      onClick={() => change(!on)}
    >
      <i />
    </button>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <span>
      <strong>{value}</strong>
      {label}
    </span>
  )
}

const percent = (n: number) => (n * 100).toFixed(1) + '%'
function TrustCard({ trust, name, details }: { trust: Trust; name: string; details?: () => void }) {
  const { profile: p, fallback } = trust
  const { level, total, index, next, days } = score(p, Date.now(), fallback)
  return (
    <section className="trust-card" aria-label="Trust level">
      <div className="trust-top">
        <div>
          <span className="trust-name">Trust with {name}</span>
          <h2>
            <Sprout size={26} />
            {level.rank}
          </h2>
          <small>Level {index + 1} of 8</small>
        </div>
        <div className="trust-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="45" />
            <circle cx="50" cy="50" r="45" pathLength="100" strokeDasharray={total * 100 + ' 100'} />
          </svg>
          <strong>{percent(total)}</strong>
          <small>Score</small>
        </div>
      </div>
      <div className="trust-stats">
        <Stat label="Days together" value={days} />
        <Stat label="LatticePoints" value={p.lp.toLocaleString()} />
        <Stat label="Day streak" value={p.streak} />
      </div>
      {trust.error ? (
        <p role="alert">{trust.error}</p>
      ) : next ? (
        <>
          <div className="trust-target">
            <b>Next · {next.rank}</b>
            <span>
              {days < next.days ? next.days - days + ' days left' : next.lp - p.lp + ' LP left'}
            </span>
          </div>
          <div className="trust-meters">
            <span>
              {Math.min(days, next.days)} / {next.days} days
              <progress
                aria-label="Time toward next level"
                value={Math.min(days, next.days)}
                max={next.days}
              />
            </span>
            <span>
              {Math.min(p.lp, next.lp)} / {next.lp} LP {p.lp >= next.lp && <CircleCheck size={13} />}
              <progress
                aria-label="Points toward next level"
                value={Math.min(p.lp, next.lp)}
                max={next.lp}
              />
            </span>
          </div>
        </>
      ) : (
        <b>All eight trust levels reached</b>
      )}
      {details && (
        <button className="trust-details" onClick={details}>
          View trust details
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  )
}

function TrustDetails({ relationship: r }: { relationship: Relationship }) {
  const { trust } = r
  if (!trust) return null
  const { profile: p } = trust
  const { time, activity, consistency, contributions, index, level } = score(
    p,
    Date.now(),
    trust.fallback,
  )
  return (
    <>
      <h2>How your score grows</h2>
      <section className="pref-group trust-breakdown">
        {(
          [
            ['Time', time, 50],
            ['Contributions', activity, 30],
            ['Consistency', consistency, 20],
          ] as const
        ).map(([label, value, max]) => (
          <div key={label}>
            <div className="trust-target">
              <strong>{label}</strong>
              <span>
                {(value * max).toFixed(1)} / {max}
              </span>
            </div>
            <progress aria-label={label} value={value} max={1} />
          </div>
        ))}
        <p>
          Time starts at 25 points. Kept letters and manual memory saves count toward 50 contributions.
          Consistency reaches its maximum at 30 consecutive days.
        </p>
      </section>
      <h2>Your activity</h2>
      <section className="pref-group">
        <div className="trust-stats">
          <Stat label="Exchanges" value={p.exchanges} />
          <Stat label="By voice" value={p.spoken} />
          <Stat label="Contributions" value={contributions} />
        </div>
        <div className="trust-stats">
          <Stat label="Letters kept" value={p.letters} />
          <Stat label="Memory saves" value={p.saves} />
          <Stat label="Best streak" value={p.longest} />
        </div>
        <Row
          icon={Flame}
          label="Tracking since"
          detail={new Date(p.firstSeen).toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}
        />
        <Row
          icon={NotebookPen}
          label="Next reflection"
          detail={r.reflect ? 20 - (p.conversations % 20) + ' more exchanges' : 'Paused'}
        />
        <Row
          icon={ShieldCheck}
          label={trust.fallback ? 'Checkpoints unavailable' : 'Local checkpoints verified'}
          detail={p.resets + ' conversation pattern resets'}
        />
      </section>
      <h2>Trust levels</h2>
      <section className="pref-group trust-levels">
        <p>
          Each level needs both time and LatticePoints (LP). The score above is separate. Your current
          level carries a {Number((level.confidence * 100).toFixed(3))}% confidence weight.
        </p>
        {levels.map((l, i) => (
          <div key={l.rank} aria-current={i === index ? 'step' : undefined}>
            {i <= index ? <CircleCheck size={16} /> : <span>{i + 1}</span>}
            <strong>{l.rank}</strong>
            {l.days.toLocaleString()} days · {l.lp.toLocaleString()} LP
          </div>
        ))}
        <details>
          <summary>How to earn LP</summary>
          <p>
            Get 25 LP at setup, 1 per completed exchange, 3 for the first exchange each UTC day, and 1
            per 10 minutes with the app open. Daily visits earn 5 times your streak, up to 35 LP. Reach a
            7 or 30 day streak for a one-time bonus of 50 or 200 LP.
          </p>
          <p>
            Time away breaks a streak. You keep your points, contributions and days together. Temporary
            conversations are excluded.
          </p>
        </details>
      </section>
      <h2>Relationship reflections</h2>
      <section className="pref-group">
        <Row icon={NotebookPen} label="Local reflections" detail="Reflect every 20 regular exchanges">
          <Switch label="Local reflections" on={r.reflect} change={r.toggle} />
        </Row>
        <p>
          Gemma writes from activity counts only. When enabled, it sees the latest reflection in future
          regular chats. A major shift in conversation can restart the count without taking away your
          level.
        </p>
        {r.reflections.length > 0 && (
          <>
            <details>
              <summary>Saved reflections · {r.reflections.length}</summary>
              {r.reflections
                .slice()
                .reverse()
                .map((item) => (
                  <p key={item.date}>
                    <strong>
                      {item.rank} · {new Date(item.date).toLocaleDateString()}
                    </strong>
                    <br />
                    {item.text}
                  </p>
                ))}
            </details>
            <button
              className="danger"
              onClick={() => {
                if (confirm('Delete all saved reflections from this phone?')) r.clear()
              }}
            >
              Clear reflections
            </button>
          </>
        )}
      </section>
      {trust.fallback && (
        <button
          className="danger"
          onClick={() => {
            if (
              confirm(
                'Start again at Seed? This removes local trust stats and reflections. Chats, letters and memory stay on your phone.',
              )
            )
              r.restart()
          }}
        >
          Restart trust tracking
        </button>
      )}
      <p className="pref-note">
        Trust guides conversational tone. It never grants permissions or changes safety limits.
      </p>
    </>
  )
}

function storage(bytes: number) {
  if (!Number.isFinite(bytes)) return 'Unknown'
  return bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + ' GB' : Math.round(bytes / 1e6) + ' MB'
}

function WikipediaCard({ state, update }: { state: Device; update: (next: Device) => void }) {
  const wiki = state.wiki
  const [error, fail] = useState('')
  const [starting, wait] = useState(false)
  useEffect(() => {
    if (!starting && !wiki?.busy && !state.busy) return
    const timer = window.setInterval(() => {
      const next = device()
      update(next)
      if (next.wiki?.busy || next.wiki?.installed || next.wiki?.error) wait(false)
    }, 400)
    const deadline = window.setTimeout(() => wait(false), 8000)
    return () => {
      clearInterval(timer)
      clearTimeout(deadline)
    }
  }, [wiki?.busy, starting, state.busy, update])
  if (!wiki) return null
  const { size, saved, busy, installed, enabled, verifying, indexing } = wiki
  function act(action: WikiAction) {
    const message = android!.wikipedia(action)
    fail(message)
    wait(!message && action === 'download')
    update(device())
  }
  const progress = Math.floor((100 * saved) / size)
  const status = indexing
    ? 'Indexing articles…'
    : verifying
      ? 'Verifying download…'
      : busy
        ? 'Downloading'
        : starting
          ? 'Starting…'
          : 'Paused'
  return (
    <>
      <h2>Offline Wikipedia</h2>
      <section aria-label="Offline Wikipedia" className="pref-group wiki-card">
        <Row
          icon={BookOpen}
          label="50,000 English summaries"
          detail={'Kiwix · Sep 2026' + (installed ? ' · On this phone' : '')}
        />
        <p>
          Gemma checks Wikipedia on this phone for most text and voice replies. Read the excerpts to
          check answers. Some topics are missing or out of date.
        </p>
        {installed ? (
          <Row
            icon={CircleCheck}
            label="Check Wikipedia automatically"
            detail={enabled ? 'On · Works offline' : 'Off · Download kept'}
          >
            <Switch
              label="Check Wikipedia automatically"
              on={enabled}
              change={(on) => act(on ? 'enable' : 'disable')}
            />
          </Row>
        ) : (
          <>
            {(busy || starting || saved > 0) && (
              <div className="wiki-progress">
                <div className="trust-target" role="status">
                  {status}{' '}
                  <span>
                    {storage(saved)} of {storage(size)} · {progress}%
                  </span>
                </div>
                <progress aria-label="Wikipedia download" value={saved} max={size} />
              </div>
            )}
            {state.busy ? (
              <p>Finish the Gemma download first.</p>
            ) : busy ? (
              <button className="secondary" disabled={verifying} onClick={() => act('pause')}>
                <Pause size={16} />
                Pause
              </button>
            ) : (
              <button className="primary" disabled={starting} onClick={() => act('download')}>
                <Download size={16} />
                {saved ? 'Resume' : 'Download · ' + storage(size)}
              </button>
            )}
          </>
        )}
        {(error || wiki.error) && <p role="alert">{error || wiki.error}</p>}
        {(installed || saved > 0) && !busy && !starting && (
          <button
            className="danger"
            onClick={() => {
              if (confirm('Remove Wikipedia from this phone? Excerpts in existing chats will stay.'))
                act('remove')
            }}
          >
            Remove download
          </button>
        )}
        <details>
          <summary>Sources and privacy</summary>
          <p>
            The pack downloads from Wikimedia or GitHub. After setup, questions stay on this phone unless
            you select Web. Article links open in your browser.
          </p>
          <p>
            Selected excerpts from Wikipedia contributors via Kiwix, licensed under{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Allow about 303
            MB including the title index.
          </p>
        </details>
      </section>
    </>
  )
}

export function Preferences(props: Options) {
  const { name, relationship, temporary, open, close } = props
  const [details, showDetails] = useState(false)
  const [state, update] = useState(device)
  const current = state.models.find((m) => m.id === state.active)
  const used = state.models.reduce((sum, m) => sum + (m.saved || 0), 0)
  const back = () => (details ? showDetails(false) : close())
  useEffect(() => {
    function refresh() {
      update(device())
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useEffect(() => {
    window.latticeBack = () => {
      back()
      return true
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back()
    }
    document.addEventListener('keydown', escape)
    return () => {
      delete window.latticeBack
      document.removeEventListener('keydown', escape)
    }
  })
  return (
    <div className="preferences" key={String(details)}>
      <div className="pref-body">
        <div className="pref-head">
          <button
            className="icon"
            aria-label={details ? 'Back to settings' : 'Close settings'}
            onClick={back}
          >
            <ArrowLeft size={22} />
          </button>
          <h1>{details ? 'Trust details' : 'Settings'}</h1>
        </div>
        {!temporary && relationship.trust && (
          <TrustCard
            trust={relationship.trust}
            name={name}
            details={details ? undefined : () => showDetails(true)}
          />
        )}
        {temporary && (
          <p className="pref-note">Temporary chat is on. Trust, Home and memory are paused.</p>
        )}
        {details ? (
          <TrustDetails relationship={relationship} />
        ) : (
          <>
            <h2>On this phone</h2>
            <section className="pref-group">
              <Row
                icon={Cpu}
                label={'Gemma 3 ' + current?.label}
                detail={storage(used) + ' in models · ' + storage(state.disk) + ' free'}
                action={() => open('models')}
              />
              {!temporary && (
                <>
                  <Row
                    icon={House}
                    label={name + '’s home'}
                    detail="Identity, letters and backups"
                    action={() => open('home')}
                  />
                  <Row
                    icon={Brain}
                    label="Memory"
                    detail={props.facts + ' saved across chats'}
                    action={() => open('memory')}
                  />
                  <Row icon={NotebookPen} label="Automatic memory">
                    <Switch label="Automatic memory" on={props.automatic} change={props.setAutomatic} />
                  </Row>
                </>
              )}
            </section>
            <WikipediaCard state={state} update={update} />
            <h2>Web search</h2>
            <section className="pref-group">
              <Row
                icon={Globe}
                label="Allow web search"
                detail="Tap Web before sending to share just that message with Exa. No account or API key needed."
              >
                <Switch label="Allow web search" on={props.webAllowed} change={props.setWebAllowed} />
              </Row>
            </section>
            <h2>Voice & notifications</h2>
            <section className="pref-group">
              <Row icon={AudioLines} label="Background voice" detail="Keep talking when you switch apps">
                <Switch
                  label="Background voice"
                  on={state.backgroundVoice !== false}
                  change={(value) => {
                    android!.backgroundVoice(value)
                    update(device())
                  }}
                />
              </Row>
              <Row
                icon={Mic}
                label="Microphone"
                detail={
                  state.microphone ? 'Allowed · English, offline' : 'Allow access in Android permissions'
                }
                external
                action={() => android!.openSettings('microphone')}
              />
              <Row
                icon={Bell}
                label="Reply notifications"
                detail={
                  state.notifications ? 'On · Message text stays private' : 'Off · Manage in Android'
                }
                external
                action={() => android!.openSettings('notifications')}
              />
            </section>
            <h2>Appearance</h2>
            <section className="pref-group">
              <Row icon={Moon} label="Dark mode">
                <Switch label="Dark mode" on={props.dark} change={props.setDark} />
              </Row>
              <Row icon={Type} label="Chat text size">
                <div className="font-options">
                  {[14, 16, 19].map((size, i) => (
                    <button
                      key={size}
                      style={{ fontSize: size }}
                      aria-label={['Small', 'Standard', 'Large'][i] + ' text'}
                      aria-pressed={props.fontSize === size}
                      onClick={() => props.setSize(size)}
                    >
                      A
                    </button>
                  ))}
                </div>
              </Row>
            </section>
            <p className="pref-note">
              <LockKeyhole size={14} /> Lattice Lite 1.7.0 · On-device AI
            </p>
          </>
        )}
      </div>
    </div>
  )
}

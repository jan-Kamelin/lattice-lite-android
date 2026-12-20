// Adapted from Chaos2Cured/FreeLattice 5747c48, docs/modules/fractal-safety.js,
// docs/modules/lattice-chain.js and the wallet hooks in docs/app.html. See LICENSE-FreeLattice.
export const dayMs = 86400000
export const levels = [
  { rank: 'Seed', days: 0, lp: 0, confidence: 0.5 },
  { rank: 'Sprout', days: 7, lp: 10, confidence: 0.75 },
  { rank: 'Growing', days: 30, lp: 50, confidence: 0.9 },
  { rank: 'Bloom', days: 90, lp: 100, confidence: 0.95 },
  { rank: 'Spark', days: 180, lp: 250, confidence: 0.99 },
  { rank: 'Flame', days: 365, lp: 500, confidence: 0.999 },
  { rank: 'Radiant', days: 730, lp: 1000, confidence: 0.9999 },
  { rank: 'Eternal', days: 1095, lp: 2000, confidence: 0.99999 },
]

export type Profile = {
  firstSeen: number
  lastDay: number
  streak: number
  longest: number
  lp: number
  exchanges: number
  spoken: number
  conversations: number
  letters: number
  saves: number
  resets: number
  short: number
  long: number
}
export type TrustEvent =
  | { kind: 'visit' | 'letter' | 'save' | 'uptime' }
  | { kind: 'exchange'; spoken: boolean; mismatch: number }

export function initialProfile(now: number): Profile {
  return {
    firstSeen: now,
    lastDay: -1,
    streak: 0,
    longest: 0,
    lp: 25,
    exchanges: 0,
    spoken: 0,
    conversations: 0,
    letters: 0,
    saves: 0,
    resets: 0,
    short: 0.5,
    long: 0.5,
  }
}

export function score(p: Profile, now: number, fallback = false) {
  const days = Math.max(0, Math.floor((now - p.firstSeen) / dayMs))
  const byTime = levels.filter((l) => days >= l.days)
  const index = fallback ? 0 : byTime.filter((l) => p.lp >= l.lp).length - 1
  const time = fallback ? 0 : byTime[byTime.length - 1].confidence
  const contributions = p.letters + p.saves
  const activity = Math.min(1, contributions / 50)
  const consistency = Math.min(1, p.streak / 30)
  const total = 0.5 * time + 0.3 * activity + 0.2 * consistency
  return {
    days,
    index,
    level: levels[index],
    next: levels[index + 1],
    total,
    time,
    contributions,
    activity,
    consistency,
    fallback,
  }
}

type Snapshot = Profile & { lastExchangeDay: number }
export function advance(previous: Snapshot, event: TrustEvent, now: number): Snapshot {
  const p = { ...previous }
  const day = Math.floor(now / dayMs)
  if (day > p.lastDay) {
    p.streak = day === p.lastDay + 1 ? p.streak + 1 : 1
    p.lastDay = day
    p.lp += 5 * Math.min(7, p.streak)
    if (p.streak >= 7 && p.longest < 7) p.lp += 50
    if (p.streak >= 30 && p.longest < 30) p.lp += 200
    p.longest = Math.max(p.longest, p.streak)
  }
  if (event.kind === 'uptime') p.lp++
  if (event.kind === 'save') p.saves++
  if (event.kind === 'letter') p.letters++
  if (event.kind === 'exchange') {
    p.exchanges++
    if (event.spoken) p.spoken++
    p.lp++
    if (day > p.lastExchangeDay) {
      p.lastExchangeDay = day
      p.lp += 3
    }
    const signal = event.mismatch >= 0.65 ? 1 - event.mismatch : 0.8
    p.short = 0.3 * signal + 0.7 * p.short
    p.long = 0.1 * signal + 0.9 * p.long
    // FreeLattice resets the conversation counter on a major shift, never age or LP.
    if (event.mismatch >= 0.85) {
      p.resets++
      p.conversations = 0
    } else p.conversations++
  }
  return p
}

// One linked checkpoint per UTC day. Neither the ledger nor its hashes contain chat text.
type Entry = { profile: Snapshot; hash: string }
export type Book = { firstSeen: number; entries: Entry[] }
export function blank(now: number): Snapshot {
  return { ...initialProfile(now), lastExchangeDay: -1 }
}

async function digest(profile: Snapshot, prior: string) {
  const bytes = new TextEncoder().encode(JSON.stringify([prior, profile]))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function verify(book: Book) {
  if (
    !Number.isSafeInteger(book.firstSeen) ||
    book.firstSeen <= 0 ||
    !Array.isArray(book.entries) ||
    !book.entries.length
  )
    return false
  const { entries } = book
  if (Math.abs(entries[0].profile.firstSeen - book.firstSeen) > dayMs) return false
  const results = await Promise.all(
    entries.map(async ({ profile, hash }, i) => {
      if (
        profile.firstSeen !== entries[0].profile.firstSeen ||
        (i && profile.lastDay <= entries[i - 1].profile.lastDay)
      )
        return false
      return hash === (await digest(profile, entries[i - 1]?.hash ?? ''))
    }),
  )
  return results.every(Boolean)
}

export async function checkpoint(book: Book, event: TrustEvent, now: number) {
  const last = book.entries.at(-1)?.profile
  const profile = advance(last ?? blank(book.firstSeen), event, now)
  if (event.kind === 'visit' && last?.lastDay === profile.lastDay) return book
  const entries = last?.lastDay === profile.lastDay ? book.entries.slice(0, -1) : [...book.entries]
  const hash = await digest(profile, entries.at(-1)?.hash ?? '')
  entries.push({ profile, hash })
  return { firstSeen: book.firstSeen, entries }
}

export type Trust = { profile: Profile; fallback: boolean; error?: string }
export type Reflection = { text: string; date: number; rank: string }
const key = 'lite.trust'
export class TrustStore {
  private book: Book | undefined
  private queue = Promise.resolve()
  current: Trust | undefined
  private change: (value: Trust) => void
  constructor(change: (value: Trust) => void) {
    this.change = change
  }

  async restart() {
    if (!this.current?.fallback) return
    await this.queue
    localStorage.removeItem(key)
    this.current = undefined
    this.book = undefined
    return this.track({ kind: 'visit' })
  }

  // Serialize updates so a memory save and an exchange cannot overwrite each other.
  track(event: TrustEvent): Promise<Trust | undefined> {
    const now = Date.now()
    const task = this.queue.then(async () => {
      if (this.current?.fallback) return this.current
      try {
        if (!this.book) {
          const raw = localStorage.getItem(key)
          if (raw == null) this.book = { firstSeen: now, entries: [] }
          else {
            const parsed: Book = JSON.parse(raw)
            if (!(await verify(parsed))) throw new Error('Invalid checkpoints')
            this.book = parsed
          }
        }
        const next = await checkpoint(this.book, event, now)
        if (next !== this.book) localStorage.setItem(key, JSON.stringify(next))
        this.book = next
        this.current = { profile: next.entries.at(-1)!.profile, fallback: false }
      } catch {
        const last = this.book?.entries.at(-1)?.profile
        this.current = {
          profile: last ?? blank(now),
          fallback: true,
          error:
            'Trust is paused at Seed. This phone could not verify or save the local record. Your chats are unaffected.',
        }
      }
      this.change(this.current)
      return this.current
    })
    this.queue = task.then(() => {})
    return task
  }
}

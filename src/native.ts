import type { Source, Turn } from './chat'

export type Model = {
  id: string
  label: string
  size: number
  saved: number
  installed: boolean
  reason: string
}
export type WikiAction = 'download' | 'pause' | 'remove' | 'enable' | 'disable'
export type Device = {
  wiki?: {
    size: number
    saved: number
    installed: boolean
    enabled: boolean
    busy: boolean
    verifying: boolean
    indexing: boolean
    error: string
  }
  total: number
  free: number
  disk: number
  cores: number
  notifications: boolean
  microphone: boolean
  backgroundVoice: boolean
  best: string
  active: string
  busy: string
  error: string
  verifying: boolean
  models: Model[]
}
declare global {
  interface Window {
    LatticeAndroid?: {
      state(): string
      readMemory?(key: string): string | null
      writeMemory?(key: string, value: string): boolean
      choose(id: string): string
      wikipedia(action: WikiAction): string
      pause(): void
      remove(id: string): void
      initialChat(): string
      openSettings(section: string): void
      backgroundVoice(enabled: boolean): void
      replyStored(token: string): void
      generate(json: string, mode: string, chatId: string): void
      stop(): void
      listen(turn: number, start: boolean): void
      speak(turn: number, text: string): void
      endVoice(): void
      exportHome(json: string): void
      theme(night: boolean): void
    }
    latticeReply?: (kind: string, value: string) => void
    latticeVoice?: (turn: number, kind: string, text: string) => void
    latticeBack?: () => boolean
  }
}

export const android = window.LatticeAndroid
export const device = (): Device => JSON.parse(android!.state())

export function nativeChat(
  turns: Turn[],
  signal: AbortSignal,
  append: (s: string) => void,
  mode: 'voice' | 'web' | 'reply' | 'letter' | 'review' | 'reflection',
  chatId = '',
  onSources?: (sources: Source[]) => void,
) {
  return new Promise<string>((resolve, reject) => {
    let length = 0
    const stop = () => android!.stop()
    signal.addEventListener('abort', stop, { once: true })
    window.latticeReply = (kind, value) => {
      if (kind === 'sources') {
        if (!signal.aborted) onSources?.(JSON.parse(value))
      } else if (kind === 'text') {
        append(value.slice(length))
        length = value.length
      } else {
        signal.removeEventListener('abort', stop)
        delete window.latticeReply
        if (kind === 'error') reject(new Error(value))
        else resolve(value)
      }
    }
    android!.generate(JSON.stringify(turns), mode, chatId)
  })
}

// The bridge has one inference slot. Review only after the visible reply has finished.
export async function reviewStatement(turns: Turn[], signal: AbortSignal) {
  if (!android || signal.aborted) return false
  let verdict = ''
  const timeout = window.setTimeout(() => android.stop(), 8000)
  try {
    await nativeChat(
      turns,
      signal,
      (delta) => {
        verdict += delta
        if (/\b(yes|no)\b/i.test(verdict) || verdict.length >= 12) android.stop()
      },
      'review',
    )
    return !signal.aborted && /^yes[.!]?$/i.test(verdict.trim())
  } catch {
    // A failed optional review must not replace or retry the user's reply.
    return false
  } finally {
    window.clearTimeout(timeout)
  }
}

import { useEffect, useState } from 'react'
import { TrustStore, score, type Trust, type Reflection } from './trust'
import { nativeChat, android } from './native'
import type { Message } from './chat'
import { mismatch, trustContext } from './trustSense'

const reflectionKey = 'lite.trustReflections'
function loadReflections(): Reflection[] {
  if (!android) return []
  try {
    const data = JSON.parse(localStorage.getItem(reflectionKey) ?? '[]')
    return Array.isArray(data) ? data.filter((r) => typeof r?.text === 'string').slice(-20) : []
  } catch {
    return []
  }
}

export function useTrust(active: boolean) {
  const [trust, update] = useState<Trust>()
  const [store] = useState(() => new TrustStore(update))
  const [reflections, setReflections] = useState(loadReflections)
  const [reflect, enable] = useState(() => {
    try {
      return !!android && localStorage.getItem('lite.reflect') !== 'false'
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!active) return
    let timer: number | undefined
    function visit() {
      window.clearInterval(timer)
      if (document.hidden) return
      void store.track({ kind: 'visit' })
      let minutes = 0
      timer = window.setInterval(() => {
        if (document.hidden) return
        minutes++
        void store.track({ kind: minutes % 10 === 0 ? 'uptime' : 'visit' })
      }, 60000)
    }
    visit()
    document.addEventListener('visibilitychange', visit)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visit)
    }
  }, [active, store])

  function saveReflections(next: Reflection[]) {
    localStorage.setItem(reflectionKey, JSON.stringify(next))
    setReflections(next)
  }
  function prepare(text: string, history: Message[]) {
    const change = mismatch(text, history)
    return {
      change,
      context: store.current
        ? trustContext(store.current, text, change, reflect ? reflections.at(-1) : undefined)
        : '',
    }
  }
  async function exchanged(
    spoken: boolean,
    change: number,
    signal: AbortSignal,
    status: (s: string) => void,
  ) {
    const current = await store.track({ kind: 'exchange', spoken, mismatch: change })
    if (!reflect || !current || current.fallback || signal.aborted) return
    const { profile: p } = current
    if (!p.conversations || p.conversations % 20 !== 0) return
    const { days, level } = score(p, Date.now())
    // A separate call on the local inference slot, with aggregate counts only. Never send the transcript.
    status('Reflecting on our chats…')
    let text = ''
    const timeout = window.setTimeout(() => android!.stop(), 12000)
    try {
      await nativeChat(
        [
          {
            role: 'system',
            content:
              'Write a brief letter to your future self about this collaboration. In two sentences reflect on how it has grown and what to ask next. Use only the given facts. Never infer private details.',
          },
          {
            role: 'user',
            content:
              days +
              ' days together, ' +
              p.exchanges +
              ' exchanges, ' +
              p.letters +
              ' kept letters, ' +
              p.saves +
              ' manual saves. Relationship stage: ' +
              level.rank +
              '.',
          },
        ],
        signal,
        (delta) => {
          text += delta
          if (text.length >= 480 || (text.match(/[.!?](?:\s|$)/g)?.length ?? 0) >= 3) android!.stop()
        },
        'reflection',
      )
      if (!signal.aborted && text.trim())
        saveReflections(
          [
            ...reflections,
            { text: text.trim().slice(0, 480), rank: level.rank, date: Date.now() },
          ].slice(-20),
        )
    } catch {
      /* Optional journaling must never replace a completed answer. */
    } finally {
      window.clearTimeout(timeout)
    }
  }
  return {
    trust,
    reflections,
    reflect,
    prepare,
    exchanged,
    contribution: (kind: 'letter' | 'save') => {
      if (active) void store.track({ kind })
    },
    clear: () => saveReflections([]),
    restart: () => {
      saveReflections([])
      void store.restart()
    },
    toggle: (value: boolean) => {
      localStorage.setItem('lite.reflect', JSON.stringify(value))
      enable(value)
    },
  }
}
export type Relationship = ReturnType<typeof useTrust>

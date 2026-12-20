import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, PhoneOff, RotateCcw, ShieldCheck, SkipForward } from 'lucide-react'
import { android, device } from './native'
import './voice.css'

const labels = {
  loading: 'Starting voice…',
  listening: 'Listening',
  thinking: 'Thinking…',
  preparing: 'Preparing reply…',
  speaking: 'Speaking',
  paused: 'Paused',
  error: 'Voice paused',
}
type Phase = keyof typeof labels
let nextTurn = 0

function spoken(text: string) {
  return text
    .replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60/g, ' Code is in the chat. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'link in chat')
    .replace(/[*_#~\x60>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

type Props = {
  name: string
  temporary: boolean
  answer: string
  ask: (text: string) => Promise<string | undefined>
  close: () => void
}

export function VoiceChat(props: Props) {
  const { name, temporary, answer, close } = props
  const [background] = useState(() => device().backgroundVoice !== false)
  const latest = useRef(props)
  latest.current = props
  const dialog = useRef<HTMLDialogElement>(null)
  const turn = useRef(0)
  const [phase, setPhase] = useState<Phase>('loading')
  const [heard, setHeard] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')

  function stop() {
    turn.current = 0
    android!.endVoice()
  }
  function listen(start = true) {
    setPhase('loading')
    setError('')
    turn.current = ++nextTurn
    android!.listen(turn.current, start)
  }
  function fail(message: string) {
    stop()
    setError(message)
    setPhase('error')
  }

  useEffect(() => {
    dialog.current!.showModal()
    window.latticeVoice = async (id, event, text) => {
      if (id !== turn.current) return
      switch (event) {
        case 'ended':
          latest.current.close()
          break
        case 'error':
          fail(text)
          break
        case 'listening':
          setPhase('listening')
          break
        case 'partial':
          setHeard(text)
          setReply('')
          break
        case 'final':
          setHeard(text)
          setReply('')
          setPhase('thinking')
          try {
            const result = await latest.current.ask(text)
            if (turn.current !== id) return
            if (!result) return fail('No reply yet. Please try again.')
            setReply(result)
            setPhase('preparing')
            android!.speak(id, spoken(result))
          } catch (e) {
            if (turn.current === id) fail(e instanceof Error ? e.message : 'Couldn’t get a reply.')
          }
          break
        case 'speaking':
          setPhase('speaking')
          break
        case 'done':
          listen(false)
      }
    }
    listen()
    return () => {
      delete window.latticeVoice
      stop()
    }
  }, [])

  const pause = phase === 'listening' || phase === 'loading'
  const skip = phase === 'speaking' || phase === 'preparing'
  const Icon = pause ? MicOff : skip ? SkipForward : phase === 'error' ? RotateCcw : Mic
  return (
    <dialog
      ref={dialog}
      className="voice-chat"
      aria-label="Voice chat"
      onCancel={close}
      data-phase={phase}
    >
      <div className="voice-heading">
        <ShieldCheck size={16} /> On device · English
      </div>
      <section>
        <div className="voice-orb" aria-hidden="true">
          {[24, 42, 66, 35, 80, 54, 32, 50, 22].map((h, i) => (
            <i key={i} style={{ height: h + '%', animationDelay: -i * 0.37 + 's' }} />
          ))}
        </div>
        <h2 role="status">{labels[phase]}</h2>
        <p>
          {phase === 'listening'
            ? 'Speak, then pause for a reply.'
            : phase === 'loading'
              ? 'Getting offline speech ready'
              : 'Microphone off'}
        </p>
      </section>
      <div className="voice-captions">
        {error && <p role="alert">{error}</p>}
        {!error && !heard && <p>Talk with {name}</p>}
        {heard && (
          <p>
            <b>You</b>
            {heard}
          </p>
        )}
        {(answer || reply) && (
          <p>
            <b>{name}</b>
            {spoken(answer || reply)}
          </p>
        )}
      </div>
      <div className="voice-actions">
        {phase !== 'thinking' && (
          <button
            onClick={() => {
              if (pause) {
                stop()
                setHeard('')
                setReply('')
                setPhase('paused')
              } else listen(!skip)
            }}
          >
            <Icon />
            {pause ? 'Pause' : skip ? 'Skip reply' : phase === 'error' ? 'Retry' : 'Resume'}
          </button>
        )}
        <button className="end-call" onClick={close}>
          <PhoneOff /> End
        </button>
      </div>
      <small>
        {phase === 'paused' || phase === 'error'
          ? 'Voice is paused. Your microphone is off.'
          : background
            ? 'Voice stays active when you switch apps.'
            : 'Switching apps will end voice chat.'}
        <br />
        {temporary
          ? 'Temporary · No history or memory'
          : 'Chat memory settings apply. Audio isn’t saved.'}
      </small>
    </dialog>
  )
}

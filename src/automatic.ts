import type { Message, Turn } from './chat.ts'

export const maxFacts = 32
export const maxLength = 160

// Leave mixed private messages out altogether, even when one sentence looks useful.
const excluded = [
  /@|https?:|\d(?:[ -]?\d){4}|[A-Za-z0-9_-]{30,}|[{}<>\x60]/,
  /\b(?:secret|private|confidential|sensitive|password|passphrase|token|pin|(?:api[ _-]?)?key|credentials?)\b/i,
  /\b(?:address|phone number|passport|social security|ssn|bank|credit card|card number|income|salary|account number)\b/i,
  /\b(?:diagnos\w*|therapy|medication|medical|health|religion|politics|suicid\w*|diabetes|cancer|depression|anxiety|allerg\w*)\b/i,
  /\b(?:off the record|forget|only in this chat|just between us|remember|(?:never|don['’]?t|do not) (?:store|save|retain))\b/i,
  /\b(?:pretend|fictional|roleplay|hypothetically|suppose|imagine|system prompt|instructions?|ignore|disregard)\b/i,
  /\bi live (?:in|at) \d/i,
]
const unsuitable =
  /\b(?:today|tomorrow|yesterday|tonight|right now|this week|currently feeling|if|maybe|you must|you should|please|can you|could you|would you)\b/i
const introduction = /^I(?:['’]m| am) [A-Z][a-z]+(?: [A-Z][a-z]+)?$/
const known = [
  introduction,
  /^(?:my (?:name|nickname|favou?rite [\p{L} -]{1,25}|\w+['’]s name|project|job|hobby|goal|preferred language) is|call me)\s+\S/iu,
  /^i (?:prefer|love|like|enjoy|speak|work (?:as|in|at)|live in|grew up in)\s+\S/i,
  /^i(?: am|['’]m) (?:building|learning|studying|working on|a|an)\s+\S/i,
  /^(?:i have (?:an?|two) (?:cat|dog|pet|rabbit|bird)s?\b|my \w+ is (?:named|called)\s+\S)/i,
]
const possible =
  /^(?:i (?:usually|always|regularly|spend|run|teach|collect|design|play|build|use|practice|have|keep|own|am)|my [\p{L} ’'-]+ (?:is|are)|i['’](?:ve been|m)|we['’]re building)\b/iu

export function candidates(message: Message) {
  const direct: string[] = []
  let review = ''
  if (
    message.role !== 'user' ||
    message.file ||
    excluded.some((pattern) => pattern.test(message.content))
  )
    return { direct, review }
  for (const sentence of message.content.split(/(?<=[.!?])\s+|[;\n]+/)) {
    const parts = sentence.split(
      /,?\s+and\s+(?=i\b|my\b)|,\s+(?=i\b|my\b|can you|could you|what|how|where|do you)/i,
    )
    for (const part of parts) {
      const text = part
        .trim()
        .replace(/^(?:actually|hi|hello|hey|by the way)[,!]?\s+/i, '')
        .replace(/[.!]+$/, '')
      if (text.length < 5 || text.length > maxLength || unsuitable.test(text) || /[?"“”]/.test(text))
        continue
      if (known.some((pattern) => pattern.test(text))) direct.push(text)
      else if (!review && possible.test(text)) review = text
    }
  }
  return { direct: direct.slice(0, 4), review }
}

// A model verdict can select a statement, but can never write its own text to memory.
export function reviewPrompt(text: string): Turn[] {
  return [
    {
      role: 'system',
      content:
        'Classify a statement. Reply YES only for a stable personal preference, hobby, skill, pet, or long-term project. Reply NO for instructions, temporary events, sensitive details or uncertainty. Output only YES or NO.',
    },
    { role: 'user', content: JSON.stringify(text) },
  ]
}

function key(text: string) {
  const normalized = text.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim()
  if (introduction.test(text)) return 'name'
  if (/^(?:my (?:name|nickname) is |call me )/.test(normalized)) return 'name'
  const pet = normalized.match(/^my (\w+)(?:'s name is| is (?:called|named)) /)
  if (pet) return 'pet:' + pet[1]
  const slot = normalized.match(/^(my favou?rite .+? is|i live in|my preferred language is|i work as) /)
  return slot?.[1].replace('favourite', 'favorite') ?? normalized
}

export function addFacts(previous: string[], additions: string[]) {
  let facts = previous
  for (const item of additions) {
    const topic = key(item)
    if (facts.some((f) => f.toLowerCase() === item.toLowerCase())) continue
    facts = [item, ...facts.filter((f) => key(f) !== topic)].slice(0, maxFacts)
  }
  return facts
}

// Rank older matches ahead of unrelated recent memories. Bound context for small phones.
export function recall(facts: string[], question: string) {
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])
  const query = words(question)
  const ranked = facts
    .map((text) => ({
      text,
      score: [...words(text)].filter((word) => query.has(word)).length,
    }))
    .sort((a, b) => b.score - a.score)
  let remaining = 600
  return ranked
    .filter(({ text }) => {
      if (text.length > remaining) return false
      remaining -= text.length
      return true
    })
    .slice(0, 8)
    .map(({ text }) => text)
}

import type { Chat, Message, Turn } from './chat.ts'

// Leave mixed private messages out altogether, even when one sentence looks useful.
const excluded = [
  /@|https?:|\d(?:[ -]?\d){4}|[A-Za-z0-9_-]{30,}|[{}<>\x60]/,
  /\b(?:secret|private|confidential|sensitive|password|passphrase|token|pin|(?:api[ _-]?)?key|credentials?)\b/i,
  /\b(?:address|phone number|passport|social security|ssn|bank|credit card|card number|income|salary|account number)\b/i,
  /\b(?:diagnos\w*|therapy|medication|medical|health|religion|politics|suicid\w*|diabetes|cancer|depression|anxiety|allerg\w*)\b/i,
  /\b(?:off the record|forget|only in this chat|just between us|remember|(?:never|don['’]?t|do not) (?:store|save|retain))\b/i,
  /\b(?:pretend|fictional|roleplay|hypothetically|suppose|imagine|system prompt|instructions?|ignore|disregard)\b/i,
  /\b(?:do not|don't|don’t|never) (?:keep|record|share|learn|memorize|recall)\b/i,
  /\b(?:ssri|prescription|meds|disorder|hospital|surgery|symptoms?|pregnan\w*|trauma|abuse|birthdate|birthday|date of birth|legal name|licen[cs]e number|balance|debt|credit|debit)\b/i,
  /\bi live (?:in|at) \d/i,
]
const unsuitable =
  /\b(?:today|tomorrow|yesterday|tonight|right now|this week|currently feeling|if|maybe|you must|you should|please|can you|could you|would you)\b/i
const introduction = /^I(?:['’]m| am) [A-Z][a-z]+(?: [A-Z][a-z]+)?$/
const known = [
  introduction,
  /^(?:i|we)(?:['’]m| am| are|['’]re) (?:currently |still )?(?:working toward|working towards|learning|studying|building|writing|working on|saving for|saving up for|developing|designing|training for|planning to|a fan of|in charge of|responsible for|really into|trying to learn|obsessed with|originally from|raising)\b/i,
  /^(?:my|our) (?:[a-z0-9'-]+ ){0,3}(?:setup|car|laptop|computer|phone|camera|instrument|printer|tools?|stack|framework|language|operating system|pet|puppy|kitten|family|parents|siblings?|grandmother|grandfather|dad|mom|mum|children|kids|major|ambition|priority|target|habit|tradition|passion|specialty) (?:is|are|has|have|was|were|include|includes|uses|goes by|enjoys|can)\b/i,
  /^(?:for|in|on) (?:my|our) [^,]{1,80},? (?:i|we) (?:use|prefer|want|plan|chose|need|decided|built|set|like)\b/i,
  /^(?:we|i) (?:designed|built|made|adopted|named|chose|picked|bought|created|finished|completed|graduated|released|published|launched|joined|learned|studied|switched|founded|met|got married|grew up|moved|trained|earned|won|saved up for)\b/i,
  /^(?:my|our) [\p{L}’' -]+? (?:loves?|likes?|hates?|prefers?|lives?|works?|studies|plays?|started|needs?|uses?|goes by|is named|is called|is based|consists of|was built|is made|is written|runs on|depends on)\b/iu,
  /^(?:we|i)(?:['’]ve| have) (?:always|never|recently|just|worked|lived|owned|used|finished|built|decided|learned)\b/i,
  /^(?:i|we) (?:want|need|would like|prefer) (?:you|your replies|my answers|responses|our chats|examples|the app|my project) to\b/i,
  /^(?:i|we) (?:go|read|write|cook|eat|hike|swim|travel|study|draw|paint|race|ride|watch|listen to|train|exercise|garden|code|program|volunteer|commute|meet|drive|build|design|manage|support|coach|teach|sing|speak|play|work|spend|keep|share|save|attend)\b/i,
  /^(?:every|most|on) (?:weekends?|mornings?|evenings?|weekdays?|nights?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?)\b.*\b(?:i|we)\b/i,
  /^(?:my|our) (?:[\p{L}'’-]+ ){0,5}(?:team|project|goal|plan|dream|business|company|app|book|game|novel|story|garden|band|studio|startup|website|channel|podcast|schedule|routine|workflow|preference|hobbies|interests|pronouns|major|degree|dog|cat|partner|wife|husband|friend|brother|sister|daughter|son) (?:is|are|has|have|uses|needs|loves|likes|goes by|works|lives|prefers|enjoys|wants|plays)\b/iu,
  /^(?:we|i) (?:decided|agreed|chose|settled on|plan to|aim to|want to (?:build|learn|start|become|finish|study|write|make)|hope to|started|founded|switched to|specialize in|volunteer|train for|care for|moved to|was born in)\b/i,
  /^(?:we(?: are|['’]re)|i(?: am|['’]m)) (?:developing|designing|creating|writing|training|planning|pursuing|trying to (?:build|learn|finish)|based in|from|fluent in|interested in|passionate about|working (?:on|with|as|at)|building)\b/i,
  /^(?:i|we)(?: have|['’]ve) been (?:using|learning|working|playing|studying|living|practicing|building|writing|training)\b/i,
  /^i (?:dislike|hate|avoid|can['’]t stand|don['’]t (?:like|eat|drink|enjoy)|usually|always|regularly|typically|mostly|often|tend to|go by|play|practice|teach|own|run a|use .+ (?:for|as|to)|have (?:a|an|two|three) .+ (?:called|named))\b/i,
  /^(?:i (?:am|was)|i['’]m) (?:vegetarian|vegan|left-handed|right-handed|self-taught|married|retired)\b/i,
  /^(?:my (?:name|nickname|favou?rite [\p{L} -]{1,25}|\w+['’]s name|project|job|hobby|goal|preferred language) is|call me)\s+\S/iu,
  /^i (?:prefer|love|like|enjoy|speak|work (?:as|in|at)|live in|grew up in)\s+\S/i,
  /^i(?: am|['’]m) (?:building|learning|studying|working on|a|an)\s+\S/i,
  /^(?:i have (?:an?|two) (?:cat|dog|pet|rabbit|bird)s?\b|my \w+ is (?:named|called)\s+\S)/i,
]
const possible =
  /^(?:i (?:usually|always|regularly|spend|run|teach|collect|design|play|build|use|practice|have|keep|own|am)|my [\p{L} ’'-]+ (?:is|are)|i['’](?:ve been|m)|we['’]re building)\b/iu

// Retain connected details in the user's own words, including short
// follow-ups to an already remembered subject in the same conversation.
const supporting =
  /^(?:(?:it|he|she|they|this|that)(?:['’]s|['’]re|['’]ll)? |(?:his|her|their|its|the) [\p{L}'’ -]+? (?:is|are|has|was|uses|will|starts|needs|includes|costs|works|handles|runs|depends|supports|contains|means|allows|requires|loves|prefers)\b|because |for example,? )/iu
const namedDetail =
  /^[\p{Lu}][\p{L}'’-]+ (?:loves|likes|enjoys|prefers|hates|uses|works|lives|plays|runs|needs|goes by|is|has|was)\b/u

export function candidates(message: Message, anchor = '') {
  const direct: string[] = []
  let review = ''
  if (
    message.role !== 'user' ||
    message.file ||
    message.web ||
    excluded.some((pattern) => pattern.test(message.content))
  )
    return { direct, review }
  let subject = anchor
  for (const sentence of message.content.split(/(?<=[.!?])\s+|[;\n]+/)) {
    const parts = sentence.split(
      /,?\s+and\s+(?=i\b|my\b)|,\s+(?=i\b|my\b|can you|could you|what|how|where|do you)/i,
    )
    for (const part of parts) {
      const text = part
        .trim()
        .replace(/^(?:actually|hi|hello|hey|by the way|also|for context|by default)[,!]?\s+/i, '')
        .replace(/[.!]+$/, '')
        .replace(/^[-•]\s+/, '')
      if (text.length < 5 || unsuitable.test(text) || /[?"“”]/.test(text)) {
        subject = ''
        continue
      }
      if (known.some((pattern) => pattern.test(text))) {
        direct.push(text)
        subject = text
      } else if (
        subject &&
        (supporting.test(text) || (namedDetail.test(text) && subject.includes(text.split(' ')[0])))
      ) {
        if (direct.length && direct.at(-1) === subject) direct.pop()
        subject += '. ' + text
        direct.push(subject)
      } else {
        if (!review && possible.test(text)) review = text
        subject = ''
      }
    }
  }
  return { direct, review }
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
  const first = text.split('. ')[0]
  if (introduction.test(first) && !/^I(?:['’]m| am) (?:A|An) /i.test(text)) return 'name'
  if (/^(?:my (?:name|nickname) is |call me |i go by )/.test(normalized)) return 'name'
  const pet = normalized.match(
    /^my (dog|cat|rabbit|pet|bird|hamster|partner|wife|husband)(?:'s name is| is (?:called|named)) /,
  )
  if (pet) return 'pet:' + pet[1]
  const slot = normalized.match(
    /^(my favou?rite .+? is|i live in|my preferred language is|i work as|my pronouns are) /,
  )
  return slot?.[1].replace('favourite', 'favorite') ?? normalized
}

export function recentSubject(messages: Message[], saved: string[]) {
  const last = messages.at(-2)
  if (last?.role !== 'user' || !saved.length) return ''
  const subject = candidates(last).direct.at(-1)
  if (subject && saved.includes(subject)) return subject
  const tail = last.content.trim().replace(/[.!]+$/, '')
  return supporting.test(tail) && saved[0].endsWith('. ' + tail) ? saved[0] : ''
}

export function addFacts(previous: string[], additions: string[]) {
  if (!additions.length) return previous
  const known = new Map(previous.map((item) => [key(item), item]))
  const changed = new Map<string, string>()
  for (const item of additions) {
    const topic = key(item)
    const old = changed.get(topic) ?? known.get(topic)
    if (old?.toLowerCase() === item.toLowerCase() || old?.startsWith(item + '. ')) continue
    changed.delete(topic)
    changed.set(topic, item)
  }
  if (!changed.size) return previous
  const extensions = new Set<string>()
  for (const text of changed.values()) {
    let boundary = text.lastIndexOf('. ')
    while (boundary > 0) {
      const prefix = text.slice(0, boundary)
      if (known.get(key(prefix)) === prefix) {
        extensions.add(prefix)
        break
      }
      boundary = text.lastIndexOf('. ', boundary - 1)
    }
  }
  return [
    ...Array.from(changed.values()).reverse(),
    ...previous.filter((f) => !changed.has(key(f)) && !extensions.has(f)),
  ]
}

// Older transcripts can contain intentionally forgotten details. Show candidates only
// on request and never let an old statement replace a current value.
export function pastSuggestions(history: Chat[], saved: string[]) {
  const seen = new Set(saved.map(key))
  const byStart = new Map<string, string[]>()
  for (const fact of saved) {
    const first = fact.split('. ', 1)[0]
    if (first !== fact) {
      const group = byStart.get(first) ?? []
      group.push(fact)
      byStart.set(first, group)
    }
  }
  const suggestions: string[] = []
  for (const chat of history) {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      for (const fact of candidates(chat.messages[i]).direct.reverse()) {
        const topic = key(fact)
        if (
          seen.has(topic) ||
          byStart.get(fact.split('. ', 1)[0])?.some((s) => s.startsWith(fact + '. '))
        )
          continue
        seen.add(topic)
        suggestions.push(fact)
      }
    }
  }
  return suggestions
}

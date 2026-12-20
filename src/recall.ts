// Storage is independent of the amount of text the model can attend to at once.
const stop = new Set(
  'about again all an and any are as at be been by can could did do does for from had has have he her here him his how in is it its just know me more my of on or our please recall remember said she should so some tell that the their them there they this to us was we were what when which who why will with would you your'.split(
    ' ',
  ),
)
const aliases = new Map<string, string>()
for (const group of [
  'favorite favourite prefer prefers preferred preference preferences',
  'named name called nickname call',
  'work working job occupation career profession',
  'live lives living based location reside',
  'build building developing develop creating create project',
  'studying study learning learn',
  'goal goals aim aims ambition',
  'hobby hobbies interest interests enjoy',
  'colour color',
  'bike bicycle',
  'cat cats kitten kittens kitty',
  'dog dogs puppy puppies',
  'decided decision chose chosen',
]) {
  const terms = group.split(' ')
  for (const term of terms) aliases.set(term, terms[0])
}

function terms(text: string) {
  const result = new Set<string>()
  for (const word of text
    .toLowerCase()
    .normalize('NFKC')
    .match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (stop.has(word) || (word.length === 1 && !/\d/.test(word))) continue
    result.add(aliases.get(word) ?? (word.length > 4 ? word.replace(/([^s])s$/, '$1') : word))
    if (['cat', 'dog', 'bird', 'rabbit', 'hamster'].includes(aliases.get(word) ?? word))
      result.add('pet')
  }
  return result
}

// Search even the tail of a long note. Overlap protects phrases across a cut.
function* passages(text: string) {
  for (const line of text.split(/\r?\n/)) {
    let start = 0
    while (start < line.length) {
      let end = Math.min(line.length, start + 420)
      if (end < line.length) {
        const space = line.lastIndexOf(' ', end)
        if (space > start + 300) end = space
        if (/[\uD800-\uDBFF]/.test(line[end - 1])) end--
      }
      const passage = line.slice(start, end).trim()
      if (passage) yield passage
      if (end === line.length) break
      start = end - 55
      if (/[\uDC00-\uDFFF]/.test(line[start])) start++
    }
  }
}

type Match = { text: string; hits: string[]; score: number }

// Rare topic words outweigh generic matches. Equal scores preserve input order.
export function recall(
  facts: string[],
  question: string,
  budget = 3000,
  options: { previous?: string; matchesOnly?: boolean; recent?: number; focus?: boolean } = {},
) {
  const query = terms(question)
  const followUp = query.size <= 2 || /\b(it|that|they|them|he|she|his|her|their)\b/i.test(question)
  const previous = terms(followUp ? (options.previous ?? '') : '')
  const frequency = new Map<string, number>()
  const matches: Match[] = []
  let count = 0
  let recent = options.matchesOnly ? 0 : (options.recent ?? 350)
  for (const fact of facts) {
    for (const text of passages(fact)) {
      count++
      const hits = [...terms(text)].filter((term) => query.has(term) || previous.has(term))
      if (!hits.length && recent <= 0) continue
      if (!hits.length) recent -= text.length + 2
      for (const hit of hits) frequency.set(hit, (frequency.get(hit) ?? 0) + 1)
      matches.push({ text, hits, score: 0 })
    }
  }
  for (const match of matches)
    for (const hit of match.hits)
      match.score += (query.has(hit) ? 1 : 0.35) * (1 + Math.log((count + 1) / frequency.get(hit)!))
  const result = new Set<string>()
  for (const { text, score } of matches.sort((a, b) => b.score - a.score)) {
    if (
      options.focus &&
      frequency.size &&
      !score &&
      !/^(?:my name is|call me|i prefer (?:your|answers|responses|concise|brief|detailed)|my pronouns are) /i.test(
        text,
      )
    )
      continue
    if (text.length > budget || result.has(text)) continue
    result.add(text)
    budget -= text.length + 2
    if (budget <= 0) break
  }
  return [...result]
}

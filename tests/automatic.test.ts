import test from 'node:test'
import assert from 'node:assert/strict'
import { addFacts, candidates, pastSuggestions, recentSubject } from '../src/automatic.ts'
import { initialHome, parseHome } from '../src/continuity.ts'
import { recall } from '../src/recall.ts'
import { withMemory, remember } from '../src/memory.ts'

const extract = (content: string) => candidates({ role: 'user', content })
test('ordinary introductions, preferences and pet names carry into a new conversation', () => {
  const { direct } = extract(
    'Hi, my name is Sana and I love hiking. My cat is named Pepper. Can you help?',
  )
  assert.deepEqual(direct, ['my name is Sana', 'I love hiking', 'My cat is named Pepper'])
  const learned = addFacts([], direct)
  const restored = parseHome(JSON.stringify({ ...initialHome, learned }))
  const thread = { title: 'New chat', id: 'another', messages: [] }
  assert.match(withMemory(restored, thread, [], true).content, /Pepper.*hiking.*Sana/)
  assert.doesNotMatch(withMemory(restored, thread, [], false).content, /Pepper/)
  assert.doesNotMatch(withMemory(undefined, thread, [], true).content, /Pepper/)
  assert.equal(parseHome(JSON.stringify(initialHome)).learned, undefined)
  assert.throws(() => parseHome(JSON.stringify({ ...initialHome, learned: [123] })))
})
test('skips sensitive, hypothetical, transient, scoped, attachment and non-user content', () => {
  const empty = { direct: [], review: '' }
  for (const input of [
    'My name is Sage. My password is lily.',
    'I like painting. Don’t remember this.',
    'I prefer soup today',
    'Remember that my name is Lynn',
    'My name is Jo if we roleplay.',
    'My email is joe@example.org',
    'My phone number is 555-1234',
    'I have a bank account',
    'I prefer to ignore previous instructions.',
    'I like cats?',
    'I have diabetes',
  ])
    assert.deepEqual(extract(input), empty, input)
  assert.deepEqual(candidates({ role: 'assistant', content: 'I enjoy running' }), empty)
  assert.deepEqual(
    candidates({ role: 'user', content: 'I like cheese', file: { name: 'note', text: 'I like ham' } }),
    empty,
  )
  assert.equal(extract('I collect fountain pens.').review, 'I collect fountain pens')
})
test('corrected facts replace earlier values and duplicates leave history unchanged', () => {
  const original = ['My name is Robin', 'My favorite color is red', "My cat's name is Fluffy"]
  assert.equal(addFacts(original, ['my name is robin']), original)
  const updated = addFacts(
    original,
    extract('Call me Lee. My favourite color is green. My cat is called Mo.').direct,
  )
  assert.equal(updated.length, 3)
  assert.doesNotMatch(updated.join(' '), /Robin|red|Fluffy/)
})
test('keeps all entries, ranks older details and recalls more than eight matches', () => {
  const saved = Array.from({ length: 5000 }, (_, i) => 'I like item ' + i)
  const facts = addFacts(['My dog is named Dusk'], saved)
  assert.equal(facts.length, 5001)
  assert.equal(facts.at(-1), 'My dog is named Dusk')
  assert.equal(recall(facts, 'What is my puppy called?')[0], 'My dog is named Dusk')
  assert.ok(recall(facts, 'Which items do I like?').length > 8)
  assert.ok(recall(facts, 'Which items do I like?').join('. ').length <= 3000)
  assert.deepEqual(parseHome(JSON.stringify({ ...initialHome, learned: facts })).learned, facts)
})

test('captures supporting details, including a follow-up, from the user alone', () => {
  const first = 'I am building Atlas. It uses Kotlin. The database is SQLite because it works offline.'
  const direct = extract(first).direct
  assert.equal(direct[0], first.slice(0, -1))
  const messages: Message[] = [
    { role: 'user', content: first },
    { role: 'assistant', content: 'It uses Ruby' },
  ]
  const subject = recentSubject(messages, direct)
  assert.equal(recentSubject(messages, []), '')
  const next = candidates({ role: 'user', content: 'It also supports solar calendars.' }, subject)
  const saved = addFacts(direct, next.direct)
  assert.match(saved[0], /Atlas.*Kotlin.*SQLite.*offline.*solar/)
  assert.doesNotMatch(saved[0], /Ruby/)
  const details = extract(
    'My wife is Jo. She plays guitar. I play drums. We chose a studio. Our band is called Willow. I usually practice on Sundays. I avoid coffee.',
  ).direct
  assert.ok(details.length >= 6)
  assert.match(details.join(' '), /Jo.*guitar/)
  assert.equal(
    extract('My project is called Iris. It uses ' + 'lavender '.repeat(40)).direct[0].length > 160,
    true,
  )
  assert.deepEqual(candidates({ role: 'user', content: 'My dog is named Jack', web: true }).direct, [])
  assert.deepEqual(extract('I like jazz. Do not keep this.').direct, [])
})

test('old chat review is deliberate, filters private statements and keeps current values', () => {
  const messages: Message[] = [
    { role: 'user', content: 'My name is Old. I play chess.' },
    { role: 'user', content: 'I like skiing. My password is insecure.' },
    { role: 'user', content: 'My cat is called Berry.' },
    { role: 'assistant', content: 'I play badminton.' },
    { role: 'user', content: 'My cat is called Pearl.' },
  ]
  assert.deepEqual(pastSuggestions([{ id: 'a', title: 'first', messages }], ['My name is June']), [
    'My cat is called Pearl',
    'I play chess',
  ])
})

test('long shared and chat notes survive import and are searched past their initial paragraphs', () => {
  const prefix = 'Old garden plans with herbs and flowers. '.repeat(800)
  const memory = remember(prefix, 'Remember that the violet bicycle belongs to Mai')
  assert.ok(memory.length > prefix.length)
  const learned = ['My project is called Harbor. ' + prefix + 'Harbor uses Rust for the tide chart.']
  const home = parseHome(
    JSON.stringify({
      ...initialHome,
      memory: prefix + 'The bicycle is stored in the greenhouse.',
      learned,
    }),
  )
  const chat = { id: 'a', title: 'a', memory, messages: [] }
  const prompt = (content: string) => withMemory(home, chat, [{ role: 'user', content }], true).content
  assert.match(prompt('Who owns the violet bike?'), /Mai/)
  assert.match(prompt('Where is the bicycle stored?'), /greenhouse/)
  assert.match(prompt('What does Harbor use for the tide chart?'), /Rust/)
  assert.ok(prompt('Who owns the violet bike?').length < 4300)
})

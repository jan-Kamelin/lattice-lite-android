import test from 'node:test'
import assert from 'node:assert/strict'
import { addFacts, candidates, recall, maxFacts } from '../src/automatic.ts'
import { initialHome, parseHome } from '../src/continuity.ts'
import { withMemory } from '../src/memory.ts'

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
test('bounds storage and retrieves older relevant details ahead of unrelated recent ones', () => {
  const facts = addFacts(
    [],
    Array.from({ length: 50 }, (_, i) => 'I like item ' + i),
  )
  assert.equal(facts.length, maxFacts)
  const selected = recall([...facts, 'My dog is named Dusk'], 'What is my dog called?')
  assert.equal(selected[0], 'My dog is named Dusk')
  assert.ok(selected.length <= 8)
})

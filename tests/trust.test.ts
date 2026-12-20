import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, blank, checkpoint, dayMs, levels, score, verify } from '../src/trust.ts'
import { mismatch, trustContext } from '../src/trustSense.ts'
const start = Date.UTC(2026, 0, 1)
test('both age and LP are necessary at every FreeLattice boundary', () => {
  const p = blank(start)
  for (const [index, l] of levels.entries()) {
    const now = start + l.days * dayMs
    assert.equal(score({ ...p, lp: l.lp }, now).index, index)
    if (index) {
      assert.equal(score({ ...p, lp: l.lp - 1 }, now).index, index - 1)
      assert.equal(score({ ...p, lp: l.lp }, now - 1).index, index - 1)
    }
  }
  const t = score({ ...p, lp: 0, letters: 10, saves: 15, streak: 15 }, start + 30 * dayMs)
  assert.equal(t.level.rank, 'Seed')
  assert.equal(t.time, 0.9)
  assert.equal(t.total, 0.7)
  assert.equal(t.contributions, 25)
  const high = { ...p, lp: 2400, letters: 70, saves: 60, streak: 38 }
  assert.equal(score(high, start + 2000 * dayMs).total, 0.999995)
  assert.equal(score(high, start + 2000 * dayMs, true).total, 0.5)
  assert.equal(score(high, start + 2000 * dayMs, true).index, 0)
})
test('UTC bonuses, milestone awards, chat and voice, voluntary contributions and breaks', () => {
  const visit = { kind: 'visit' } as const
  let p = advance(blank(start), visit, start)
  assert.equal(p.lp, 30)
  assert.deepEqual(advance(p, visit, start + 1000), p)
  p = advance(p, { kind: 'exchange', spoken: true, mismatch: 0 }, start)
  p = advance(p, { kind: 'exchange', spoken: false, mismatch: 0 }, start)
  assert.equal(p.lp, 35)
  assert.equal(p.spoken, 1)
  assert.equal(p.exchanges, 2)
  p = advance(p, { kind: 'letter' }, start)
  p = advance(p, { kind: 'save' }, start)
  for (let i = 1; i < 30; i++) p = advance(p, visit, start + i * dayMs)
  assert.equal(p.lp, 35 + 135 + 23 * 35 + 50 + 200)
  assert.equal(p.streak, 30)
  const after = advance(p, visit, start + 32 * dayMs)
  assert.equal(after.streak, 1)
  assert.equal(after.lp, p.lp + 5)
  assert.equal(after.longest, 30)
  assert.equal(after.saves + after.letters, 2)
})
test('daily hash chain detects altered counters and first-seen dates', async () => {
  const a = await checkpoint({ firstSeen: start, entries: [] }, { kind: 'visit' }, start)
  const b = await checkpoint(a, { kind: 'letter' }, start + 10)
  const c = await checkpoint(b, { kind: 'visit' }, start + dayMs)
  assert.equal(c.entries.length, 2)
  assert.equal(await verify(JSON.parse(JSON.stringify(c))), true)
  assert.equal(await verify({ ...c, firstSeen: start - 2 * dayMs }), false)
  c.entries[0].profile.lp++
  assert.equal(await verify(c), false)
})
test('a major mismatch resets reflection count and preserves accumulated LP and contributions', () => {
  const history = Array.from({ length: 6 }, () => ({
    role: 'user' as const,
    content: 'Let us talk about flowers.',
  }))
  const msg = 'A legal diagnosis prescription investment.'
  assert.equal(mismatch(msg, history.slice(0, 4)), 0)
  const change = mismatch(msg, history)
  assert.ok(change >= 0.85)
  const p = advance(
    { ...blank(start), lp: 100, conversations: 15, letters: 6 },
    { kind: 'exchange', mismatch: change, spoken: false },
    start,
  )
  assert.equal(p.conversations, 0)
  assert.equal(p.letters, 6)
  assert.equal(p.resets, 1)
  assert.ok(p.lp > 100)
  assert.match(trustContext({ profile: p, fallback: false }, msg, change), /genuine question/)
})

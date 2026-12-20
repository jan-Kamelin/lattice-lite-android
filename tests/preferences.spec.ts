import { expect, test } from '@playwright/test'

test('Android settings show trust, preserve preferences and isolate temporary chats', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.assign(window, {
      LatticeAndroid: {
        theme() {},
        stop() {},
        initialChat: () => '',
        state: () =>
          JSON.stringify({
            active: 'MEDIUM',
            best: 'MEDIUM',
            total: 6100000000,
            cores: 8,
            disk: 35200000000,
            notifications: true,
            microphone: true,
            backgroundVoice: localStorage.bg !== 'false',
            models: [
              {
                id: 'MEDIUM',
                label: '1B',
                size: 806058272,
                saved: 806058272,
                installed: true,
                reason: '',
              },
            ],
          }),
        backgroundVoice: (v: boolean) => {
          localStorage.bg = String(v)
        },
        openSettings: (target: string) => {
          sessionStorage.target = target
        },
        generate: (json: string, mode: string) => {
          sessionStorage.request = json
          setTimeout(() => {
            window.latticeReply?.(
              'text',
              mode === 'reflection' ? 'A new chapter together.' : 'A local response',
            )
            window.latticeReply?.('done', '')
          }, 10)
        },
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const toggle = (name: string) => page.getByRole('switch', { name, exact: true })
  const settings = async () => {
    await button('Open sidebar').click()
    await button('Settings').click()
  }
  const ask = async (text: string) => {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
  }
  const profile = () =>
    page.evaluate(() => JSON.parse(localStorage['lite.trust']).entries.at(-1).profile)
  await ask('Hello from this phone')
  expect(await page.evaluate(() => sessionStorage.request)).toContain('Relationship context: Seed')
  await button('Regenerate').click()
  await expect(button('Regenerate')).toBeVisible()
  expect((await profile()).exchanges).toBe(1)
  await settings()
  await expect(page.getByText('Seed', { exact: true })).toBeVisible()
  await expect(page.getByText('25.7%')).toBeVisible()
  await page.screenshot({ path: 'test-results/settings14.png', fullPage: true })
  await button('View trust details').click()
  await expect(page.getByText('Eternal')).toBeVisible()
  await page.screenshot({ path: 'test-results/trust14.png' })
  await toggle('Local reflections').click()
  await page.evaluate(() => window.latticeBack?.())
  await toggle('Background voice').click()
  await expect(toggle('Background voice')).not.toBeChecked()
  await toggle('Dark mode').click()
  await button('Large text').click()
  await page.getByRole('button', { name: /Reply notifications/ }).click()
  expect(await page.evaluate(() => sessionStorage.target)).toBe('notifications')
  await page.getByRole('button', { name: /Microphone/ }).click()
  expect(await page.evaluate(() => sessionStorage.target)).toBe('microphone')
  await toggle('Automatic memory').click()
  await page.getByRole('button', { name: /^Memory / }).click()
  await page.getByPlaceholder('Preferences, ongoing projects, names…').fill('Prefer concise answers')
  await button('Save memory').click()
  await expect.poll(async () => (await profile()).saves).toBe(1)
  await page.getByRole('button', { name: /^Gemma 3/ }).click()
  await expect(page.getByText('On-device models')).toBeVisible()
  await button('Close').click()
  await button('Close settings').click()
  await page.reload()
  await settings()
  await expect(toggle('Dark mode')).toBeChecked()
  await expect(toggle('Automatic memory')).not.toBeChecked()
  await expect(button('Large text')).toHaveAttribute('aria-pressed', 'true')
  await button('View trust details').click()
  await expect(toggle('Local reflections')).not.toBeChecked()
  await button('Back to settings').click()
  await button('Close settings').click()
  await button('Temporary chat').click()
  const previous = await profile()
  await ask('Temporary message')
  expect(await page.evaluate(() => sessionStorage.request)).not.toContain('Relationship context')
  expect(await profile()).toEqual(previous)
  await settings()
  await expect(button('View trust details')).toHaveCount(0)
  await expect(page.getByText(/Trust, Home and memory are paused/)).toBeVisible()
})

test('a twentieth exchange creates a private local reflection and integrity failure falls back to Seed', async ({
  page,
}) => {
  const { checkpoint, dayMs } = await import('../src/trust')
  const now = Date.now()
  let book = await checkpoint(
    { firstSeen: now - 8 * dayMs, entries: [] },
    { kind: 'visit' },
    now - 8 * dayMs,
  )
  for (let i = 0; i < 19; i++)
    book = await checkpoint(book, { kind: 'exchange', spoken: false, mismatch: 0 }, now)
  await page.setViewportSize({ width: 340, height: 740 })
  await page.addInitScript((seed) => {
    if (!localStorage['lite.trust']) localStorage['lite.trust'] = seed
    localStorage['lite.dark'] = 'true'
    Object.assign(window, {
      LatticeAndroid: {
        theme() {},
        stop() {},
        state: () =>
          JSON.stringify({
            active: 'SMALL',
            models: [{ id: 'SMALL', label: '270M', saved: 253115424 }],
            disk: 2500000000,
          }),
        generate: (json: string, mode: string) => {
          sessionStorage[mode] = json
          setTimeout(() => {
            window.latticeReply?.(
              'text',
              mode === 'reflection' ? 'We reached twenty exchanges.' : 'A private reply',
            )
            window.latticeReply?.('done', '')
          }, 10)
        },
      },
    })
  }, JSON.stringify(book))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  async function open() {
    await button('Open sidebar').click()
    await button('Settings').click()
  }
  await open()
  await expect(page.getByText('Sprout', { exact: true })).toBeVisible()
  await button('Close settings').click()
  const ask = async (text: string) => {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
  }
  await ask('My unique private phrase')
  expect(await page.evaluate(() => sessionStorage.reflection)).not.toMatch(
    /unique private|A private reply/,
  )
  expect(await page.evaluate(() => JSON.parse(localStorage['lite.trustReflections'])[0].rank)).toBe(
    'Sprout',
  )
  await ask('Hello again')
  expect(await page.evaluate(() => sessionStorage.reply)).toContain('We reached twenty exchanges.')
  await open()
  await button('View trust details').click()
  await page.screenshot({ path: 'test-results/trust-dark.png' })
  await page.getByText('Saved reflections · 1').click()
  await expect(page.getByText('We reached twenty exchanges.')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await button('Clear reflections').click()
  await expect(page.getByText('Saved reflections · 1')).toHaveCount(0)
  await page.evaluate(() => {
    const data = JSON.parse(localStorage['lite.trust'])
    data.entries[0].profile.lp++
    localStorage['lite.trust'] = JSON.stringify(data)
  })
  await page.reload()
  await open()
  await expect(page.getByRole('alert')).toContainText('paused at Seed')
  await button('View trust details').click()
  page.once('dialog', (d) => d.accept())
  await button('Restart trust tracking').click()
  await expect(page.getByText('Local checkpoints verified')).toBeVisible()
  expect(await page.evaluate(() => localStorage['lite.history'])).toContain('unique private phrase')
})

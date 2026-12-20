import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    if (!sessionStorage.first) {
      sessionStorage.first = 'true'
      localStorage['lite.home'] = JSON.stringify({
        name: 'Harmonia',
        voice: 'Thoughtful',
        memory: 'Shared note',
        letters: [],
        learned: [
          'My dog is named Juniper. She loves long walks in the woods',
          'I play violin',
          'My project is called Aurora. It maps the stars.',
          ...Array.from({ length: 29 }, (_, i) => 'I like tea blend ' + i),
        ],
      })
      localStorage['lite.history'] = JSON.stringify([
        {
          id: 'old',
          title: 'Earlier chat',
          memory: 'Chat only',
          messages: [
            { role: 'user', content: 'I paint watercolors on weekends.' },
            { role: 'assistant', content: 'I live in Rome.' },
          ],
        },
      ])
    }
    Object.assign(window, {
      LatticeAndroid: {
        theme() {},
        state: () => JSON.stringify({ active: 'M', models: [{ id: 'M', label: '1B' }] }),
        readMemory: (key: string) => sessionStorage['file.' + key] ?? '',
        writeMemory: (key: string, text: string) => {
          if (sessionStorage.fail === key) return false
          sessionStorage['file.' + key] = text
          return true
        },
        generate: (json: string) => {
          sessionStorage.prompt = JSON.parse(json)[0].content
          setTimeout(() => {
            window.latticeReply?.('text', 'A reply')
            window.latticeReply?.('done', '')
          }, 10)
        },
      },
    })
  })
})

test('migrates 1.5 data, captures linked details, searches and selectively restores old statements', async ({
  page,
}) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const facts = () => page.evaluate(() => JSON.parse(sessionStorage['file.home']).learned)
  const ask = async (question: string) => {
    await page.getByLabel('Message', { exact: true }).fill(question)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
  }
  await expect(button('Memory')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('lite.home'))).toBeNull()
  expect(await page.evaluate(() => sessionStorage['file.history'])).toContain('Chat only')
  await ask('My project is called Finch. It uses Kotlin. The database is SQLite.')
  await ask('It runs offline because the farm has no reception.')
  expect(await facts()).toContain('My dog is named Juniper. She loves long walks in the woods')
  expect((await facts())[0]).toMatch(/Finch.*Kotlin.*SQLite.*farm/)
  expect((await facts()).filter((s: string) => s.includes('Finch'))).toHaveLength(1)
  await button('Memory').click()
  await page.screenshot({ path: 'test-results/memory16.png' })
  await page.getByLabel('Search memories').fill('tea blend 28')
  await button('Forget I like tea blend 28').click()
  await button('Review past chats').click()
  await expect(button('Keep I live in Rome')).toHaveCount(0)
  await button('Keep I paint watercolors on weekends').click()
  await button('Back to saved memories').click()
  const long = 'My reading list includes Dune. '.repeat(240)
  await page
    .getByPlaceholder('Preferences, ongoing projects, names…')
    .fill(long + 'The library is called Sequoia.')
  await page
    .getByPlaceholder('Things to remember in this conversation…')
    .fill(long + 'The library has secret shelves.')
  await button('Save memory').click()
  await page.reload()
  await ask('Which database did we pick for Finch and why does it run offline?')
  const system = () => page.evaluate(() => sessionStorage.prompt)
  expect(await system()).toMatch(/Finch.*Kotlin.*SQLite.*farm/)
  await page.getByText(/Saved details for this reply/).click()
  await expect(page.locator('.recall-details li').first()).toHaveText(/Finch.*Kotlin.*SQLite.*farm/)
  expect(await facts()).toContain('I paint watercolors on weekends')
  expect(await facts()).not.toContain('I like tea blend 28')
  await ask('What is the library called?')
  expect(await system()).toContain('Sequoia')
  expect(await system()).not.toContain('secret shelves')
  await button('Temporary chat').click()
  await ask('My project is called Bluebird.')
  expect(await facts()).not.toContain('My project is called Bluebird')
  expect(await system()).not.toMatch(/Sequoia|Finch|Juniper/)
})

test('failed migration preserves the old data and a failed read cannot overwrite a snapshot', async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.fail = 'home'
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('home')
  expect(await page.evaluate(() => localStorage['lite.home'])).toContain('Juniper')
  await page.evaluate(() => {
    sessionStorage['file.home'] = 'broken'
  })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('home')
  await page.evaluate(() => sessionStorage.removeItem('fail'))
  await page.getByRole('button', { name: 'Memory', exact: true }).click()
  await page.getByPlaceholder('Preferences, ongoing projects, names…').fill('New notes')
  await page.getByText('Save memory', { exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage['file.home'])).toBe('broken')
})

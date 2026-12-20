import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.assign(window, {
      LatticeAndroid: {
        state: () =>
          JSON.stringify({
            active: 'MEDIUM',
            best: 'MEDIUM',
            disk: 12000000000,
            cores: 8,
            models: [{ id: 'MEDIUM', label: '1B', installed: true, saved: 806058272 }],
          }),
        theme() {},
        initialChat: () => sessionStorage.opened,
        replyStored: (token: string) => {
          sessionStorage.saved = token
        },
        generate: (json: string, mode: string, id: string) => {
          sessionStorage.mode = mode
          sessionStorage.opened = id
          sessionStorage.request = json
          if (mode === 'web') {
            sessionStorage.query = JSON.parse(json).at(-1).content
            if (sessionStorage.hold) return
            if (sessionStorage.fail) {
              window.latticeReply?.('error', 'No usable web results. Try a more specific search.')
              return
            }
            window.latticeReply?.(
              'sources',
              JSON.stringify([
                {
                  title: 'Moon to Mars | NASA’s Artemis Program',
                  url: 'https://www.nasa.gov/humans-in-space/artemis/',
                  snippet:
                    'Under Artemis, NASA will send astronauts on increasingly difficult missions to explore more of the Moon.',
                },
                {
                  title: 'What is Artemis?',
                  url: 'https://www.nasa.gov/general/what-is-artemis/',
                  snippet: 'With Artemis missions, NASA will land astronauts on the Moon.',
                },
              ]),
            )
          }
          setTimeout(() => {
            window.latticeReply?.(
              'text',
              mode === 'web'
                ? 'Artemis is NASA’s program to explore the Moon with astronauts and prepare for future missions to Mars. [1] [2]'
                : 'A local reply',
            )
            window.latticeReply?.('done', id ? 'ack' : '')
          }, 90)
        },
        stop: () => window.latticeReply?.('done', ''),
      },
    })
  })
  await page.goto('/')
})

test('one-shot search displays real link targets, saves sources and returns to local chat', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const prompt = page.getByLabel('Message', { exact: true })
  const question = 'What is NASA’s Artemis program?'
  await expect(button('Web search')).toHaveAttribute('aria-pressed', 'false')
  await button('Web search').click()
  await expect(button('Attach a text file')).toHaveCount(0)
  await expect(page.getByText(/Only this message goes to Exa/)).toBeVisible()
  await prompt.fill(question)
  await page.screenshot({ path: 'test-results/web15.png' })
  await button('Search with Exa').click()
  await expect(page.locator('.web-sources a')).toHaveCount(2)
  await expect(page.getByRole('link', { name: /Moon to Mars/ })).toHaveAttribute(
    'href',
    'https://www.nasa.gov/humans-in-space/artemis/',
  )
  await expect.poll(() => page.evaluate(() => sessionStorage.saved)).toBe('ack')
  expect(await page.evaluate(() => sessionStorage.query)).toBe(question)
  await expect(button('Web search')).toHaveAttribute('aria-pressed', 'false')
  await page.screenshot({ path: 'test-results/sources15.png' })
  await page.reload()
  await page.getByText('Excerpt').first().click()
  await expect(page.getByText(/Under Artemis/)).toBeVisible()
  await page.evaluate(() => (sessionStorage.fail = 'yes'))
  await button('Search again with Exa').click()
  await expect(page.getByRole('alert')).toContainText('No usable web results')
  await expect(page.locator('.web-sources a')).toHaveCount(2)
  await page.evaluate(() => sessionStorage.removeItem('fail'))
  await prompt.fill('Tell me more')
  await button('Send').click()
  await expect(button('Regenerate')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.mode)).toBe('reply')
  expect(await page.evaluate(() => sessionStorage.request)).not.toContain('Under Artemis')
  await button('Open sidebar').click()
  await button('Settings').click()
  await page.getByRole('switch', { name: 'Allow web search' }).click()
  await button('Close settings').click()
  await page.reload()
  await expect(button('Send')).toBeVisible()
  await expect(button('Web search')).toHaveCount(0)
})

test('search privacy, limits, stop, retries, offline fallback and temporary chats', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const prompt = page.getByLabel('Message', { exact: true })
  await page.setViewportSize({ width: 320, height: 660 })
  await expect(button('Send')).toBeInViewport({ ratio: 1 })
  await page.locator('.controls input').setInputFiles({
    name: 'test.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('private bytes'),
  })
  await expect(button('Remove attachment test.txt')).toBeVisible()
  await expect(button('Web search')).toHaveCount(0)
  await prompt.fill('Read this')
  await button('Send').click()
  await expect(button('Regenerate')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.mode)).toBe('reply')
  await button('Web search').click()
  await prompt.fill('x'.repeat(501))
  await button('Search with Exa').click()
  await expect(page.getByText(/Shorten your web search/)).toBeVisible()
  await page.evaluate(() => (sessionStorage.hold = 'yes'))
  await prompt.fill('Moon')
  await button('Search with Exa').click()
  await expect(page.getByText('Searching the web with Exa…')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.query)).toBe('Moon')
  await button('Stop').click()
  await page.evaluate(() => {
    sessionStorage.removeItem('hold')
    sessionStorage.fail = 'yes'
  })
  await button('Retry with Exa').click()
  await expect(page.getByRole('alert')).toContainText('No usable web results')
  await button('Answer offline').click()
  await expect(button('Regenerate')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.mode)).toBe('reply')
  await button('Temporary chat').click()
  await page.evaluate(() => sessionStorage.removeItem('fail'))
  await button('Web search').click()
  await prompt.fill('Temporary test')
  await button('Search with Exa').click()
  await expect(page.locator('.web-sources a')).toHaveCount(2)
  expect(await page.evaluate(() => sessionStorage.opened)).toBe('')
  expect(await page.evaluate(() => localStorage['lite.history'])).not.toContain('Temporary test')
  expect(await page.evaluate(() => sessionStorage.request)).not.toContain('private bytes')
})

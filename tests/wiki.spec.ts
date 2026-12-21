import { expect, test } from '@playwright/test'

test('Wikipedia installs inside Settings, keeps sources and regenerates offline', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const size = 296858160
    const blank = {
      size,
      installed: false,
      busy: false,
      enabled: false,
      saved: 0,
      verifying: false,
      indexing: false,
      error: '',
    }
    const read = () => JSON.parse(sessionStorage.wiki || JSON.stringify(blank))
    Object.assign(window, {
      LatticeAndroid: {
        state: () =>
          JSON.stringify({
            active: 'MEDIUM',
            best: 'MEDIUM',
            disk: 12000000000,
            cores: 8,
            models: [{ id: 'MEDIUM', label: '1B', installed: true, saved: 806058272 }],
            wiki: read(),
          }),
        theme() {},
        initialChat: () => sessionStorage.opened,
        replyStored() {},
        wikipedia(action: string) {
          let wiki = read()
          if (action === 'download') {
            if (!wiki.saved) wiki.saved = 85000000
            wiki.busy = true
          } else if (action === 'pause') wiki.busy = false
          else if (action === 'remove') wiki = blank
          else wiki.enabled = action === 'enable'
          sessionStorage.wiki = JSON.stringify(wiki)
          return ''
        },
        generate(json: string, mode: string, id: string) {
          const turns = JSON.parse(json)
          sessionStorage.opened = id
          sessionStorage.turns = json
          sessionStorage.modes = (sessionStorage.modes || '') + mode
          const hit = turns.at(-1).content.includes('Mars')
          if (read().enabled)
            window.latticeReply?.(
              'sources',
              JSON.stringify(
                hit
                  ? [
                      {
                        provider: 'wikipedia',
                        title: 'Mars',
                        url: 'https://en.wikipedia.org/wiki/Mars',
                        snippet:
                          'Mars is the fourth planet from the Sun. It is also known as the "Red Planet", for its orange-red appearance.',
                      },
                    ]
                  : [],
              ),
            )
          window.latticeReply?.(
            'text',
            hit ? 'Mars is the fourth planet from the Sun. [1]' : 'I don’t know.',
          )
          window.latticeReply?.('done', '')
        },
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const settings = async () => {
    await button('Open sidebar').click()
    await button('Settings').click()
  }
  await settings()
  const card = page.getByRole('region', { name: 'Offline Wikipedia' })
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: 'test-results/wiki-settings.png' })
  await button('Download · 297 MB').click()
  await expect(card).toContainText('85 MB of 297 MB')
  await button('Pause').click()
  await button('Close settings').click()
  await page.reload()
  await settings()
  await button('Resume').click()
  const setWiki = async (flags: Record<string, boolean | number>) =>
    page.evaluate((flags) => {
      sessionStorage.wiki = JSON.stringify({ ...JSON.parse(sessionStorage.wiki), ...flags })
    }, flags)
  await setWiki({ saved: 296858160, verifying: true })
  await expect(card).toContainText('Verifying download')
  await setWiki({ indexing: true })
  await expect(card).toContainText('Indexing articles')
  await setWiki({ busy: false, installed: true, enabled: true, verifying: false, indexing: false })
  const toggle = page.getByRole('switch', { name: 'Check Wikipedia automatically' })
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await page.getByRole('switch', { name: 'Allow web search' }).click()
  await button('Close settings').click()
  const prompt = page.getByLabel('Message', { exact: true })
  await prompt.fill('Tell me about Mars')
  await button('Send').click()
  await expect(page.getByText(/Mars is the fourth planet from the Sun. It/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Mars/ })).toHaveAttribute(
    'href',
    'https://en.wikipedia.org/wiki/Mars',
  )
  const sys = await page.evaluate(() => JSON.parse(sessionStorage.turns)[0])
  for (const text of [sys.content, sys.compact]) expect(text).toContain('I don’t know')
  await page.screenshot({ path: 'test-results/wiki-answer.png' })
  await page.reload()
  await expect(page.getByText('Offline Wikipedia', { exact: false })).toBeVisible()
  await button('Regenerate').click()
  await expect.poll(() => page.evaluate(() => sessionStorage.modes)).toBe('replyreply')
  await prompt.fill('Who founded Zxxkzland?')
  await button('Send').click()
  await expect(page.getByText('No matching article in offline Wikipedia')).toBeVisible()
  await button('Regenerate').click()
  await expect.poll(() => page.evaluate(() => sessionStorage.modes)).toBe('replyreplyreplyreply')
  await settings()
  page.once('dialog', (dialog) => dialog.accept())
  await button('Remove download').click()
  await expect(button('Download · 297 MB')).toBeVisible()
})

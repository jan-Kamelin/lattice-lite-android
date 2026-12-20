import { expect, test } from '@playwright/test'

test('Android commits the typed reply before acknowledging it and restores the notified chat', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.assign(window, {
      LatticeAndroid: {
        state: () => JSON.stringify({ active: 'SMALL', models: [{ id: 'SMALL', label: '270M' }] }),
        theme() {},
        initialChat: () => sessionStorage.openChat || '',
        generate(_json: string, mode: string, chatId: string) {
          sessionStorage.mode = mode
          if (mode === 'review') {
            window.latticeReply?.('text', 'YES')
            window.latticeReply?.('done', '')
            return
          }
          sessionStorage.chatId = chatId
        },
        replyStored(token: string) {
          sessionStorage.receipt = token
          sessionStorage.atReceipt = localStorage['lite.history']
        },
        stop() {
          window.latticeReply?.('done', '')
        },
      },
    })
  })
  const ask = async (value: string) => {
    await page.getByLabel('Message', { exact: true }).fill(value)
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible()
    expect(await page.evaluate(() => sessionStorage.mode)).toBe('reply')
  }
  const finish = async (reply: string, token: string) => {
    await page.evaluate(
      ([message, id]) => {
        window.latticeReply?.('text', message)
        window.latticeReply?.('done', id)
      },
      [reply, token],
    )
    await expect.poll(() => page.evaluate(() => sessionStorage.receipt)).toBe(token)
  }
  await page.goto('/')
  await ask('I collect fountain pens.')
  await finish('What do you like writing?', '11')
  expect(await page.evaluate(() => sessionStorage.mode)).toBe('review')
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.atReceipt)[0])
  expect(saved.messages.at(-1).content).toBe('What do you like writing?')
  expect(saved.id).toBe(await page.evaluate(() => sessionStorage.chatId))
  await page.evaluate(() => {
    sessionStorage.openChat = sessionStorage.chatId
  })
  await page.reload()
  await expect(page.getByText('What do you like writing?')).toBeVisible()
  await page.getByRole('button', { name: 'Temporary chat' }).click()
  await ask('A private question')
  expect(await page.evaluate(() => sessionStorage.chatId)).toBe('')
  await finish('A private reply', '12')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('private')
  await ask('Stop this')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.receipt)).toBe('12')
})

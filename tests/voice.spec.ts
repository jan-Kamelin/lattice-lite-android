import { expect, test } from '@playwright/test'

test('Android voice takes turns locally, supports interruption and respects temporary chats', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.assign(window, {
      LatticeAndroid: {
        state: () => JSON.stringify({ active: 'SMALL', models: [{ id: 'SMALL', label: '270M' }] }),
        theme() {},
        listen(id: number, start: boolean) {
          sessionStorage.start = String(start)
          sessionStorage.turn = id
          window.latticeVoice?.(id, 'listening', '')
        },
        endVoice() {
          sessionStorage.stopped = sessionStorage.turn
        },
        generate(request: string, mode: string, chatId: string) {
          sessionStorage.mode = mode
          sessionStorage.chatId = chatId
          sessionStorage.request = request
          if (request.includes('Long question')) return
          setTimeout(() => {
            window.latticeReply?.('text', 'How about **a walk**?')
            window.latticeReply?.('done', '')
          }, 10)
        },
        stop() {
          sessionStorage.cancelled = 'yes'
          window.latticeReply?.('done', '')
        },
        speak(id: number, text: string) {
          sessionStorage.spoken = text
          window.latticeVoice?.(id, 'speaking', '')
        },
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const emit = (kind: string, text = '', offset = 0) =>
    page.evaluate(
      ([event, value, delta]) => {
        window.latticeVoice?.(Number(sessionStorage.turn) + Number(delta), String(event), String(value))
      },
      [kind, text, offset],
    )
  const dialog = page.getByRole('dialog')
  await button('Start voice chat').click()
  await expect(dialog).toContainText('Listening')
  await expect(dialog).toContainText('Voice stays active when you switch apps')
  expect(await page.evaluate(() => sessionStorage.start)).toBe('true')
  await emit('partial', 'I like')
  await expect(dialog).toContainText('I like')
  await emit('final', 'I like hiking')
  await expect(dialog).toContainText('Speaking')
  await expect(dialog).toContainText('How about a walk?')
  expect(await page.evaluate(() => sessionStorage.spoken)).toBe('How about a walk?')
  expect(await page.evaluate(() => sessionStorage.mode)).toBe('voice')
  expect(await page.evaluate(() => sessionStorage.chatId)).toBe('')
  await emit('background') // An app visibility change does not end the call.
  await emit('done')
  expect(await page.evaluate(() => sessionStorage.start)).toBe('false')
  await expect(dialog).toContainText('Listening')
  await page.screenshot({ path: 'test-results/voice.png' })
  await emit('final', 'Where should I go?')
  await expect(dialog).toContainText('Speaking')
  const context = await page.evaluate(() => JSON.parse(sessionStorage.request))
  expect(context[0].content).toContain('spoken conversation')
  expect(context.slice(1).map((turn: { content: string }) => turn.content)).toEqual([
    'I like hiking',
    'How about **a walk**?',
    'Where should I go?',
  ])
  await button('Skip reply').click()
  await emit('done', '', -1)
  await expect(dialog).toContainText('Listening')
  expect(await page.evaluate(() => sessionStorage.turn)).toBe('3')
  await button('Pause').click()
  await emit('final', 'Should be ignored')
  await expect(dialog).toContainText('Paused')
  await button('Resume').click()
  await emit('error', 'Microphone unavailable')
  await expect(dialog).toContainText('Microphone unavailable')
  await button('Retry').click()
  await expect(dialog).toContainText('Listening')
  await button('End').click()
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => localStorage['lite.home'])).toContain('I like hiking')
  await button('Temporary chat').click()
  await button('Start voice chat').click()
  await expect(dialog).toContainText('Temporary')
  await emit('final', 'I like sailing')
  await expect(dialog).toContainText('Speaking')
  expect(await page.evaluate(() => sessionStorage.request)).not.toContain('hiking')
  await emit('ended') // Notification action
  await expect(dialog).toHaveCount(0)
  await emit('done')
  expect(await page.evaluate(() => sessionStorage.turn === sessionStorage.stopped)).toBe(true)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sailing')
  await button('Start voice chat').click()
  await emit('final', 'Long question')
  await expect(dialog).toContainText('Thinking')
  await page.evaluate(() => window.latticeBack?.())
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.cancelled)).toBe('yes')
  expect(await page.evaluate(() => sessionStorage.stopped === sessionStorage.turn)).toBe(true)
})

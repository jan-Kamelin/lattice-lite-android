import { expect, test } from '@playwright/test'

test('Android first launch, one-tap download and persistent local memory', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    let busy = ''
    let chosen = localStorage.getItem('installed') || ''
    const models = ['SMALL', 'MEDIUM', 'LARGE'].map((id, i) => ({
      id,
      label: ['270M', '1B', '4B'][i],
      size: [253115424, 806058272, 2489894016][i],
      saved: 0,
      installed: false,
      reason: i === 2 ? 'Close other apps to free up RAM' : '',
    }))
    Object.assign(window, {
      LatticeAndroid: {
        state: () =>
          JSON.stringify({
            total: 6000000000,
            free: 2500000000,
            cores: 8,
            disk: 42000000000,
            best: 'MEDIUM',
            active: chosen,
            busy,
            models: models.map((m) => (m.id === chosen ? { ...m, installed: true, saved: m.size } : m)),
          }),
        choose: (id: string) => {
          busy = id
          setTimeout(() => {
            localStorage.setItem('installed', id)
            chosen = id
            busy = ''
          }, 600)
          return ''
        },
        generate: (text: string) => {
          sessionStorage.setItem('request', text)
          setTimeout(() => {
            window.latticeReply?.('text', 'A reply')
            window.latticeReply?.('done', '')
          }, 50)
        },
        theme: () => {},
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByText('Gemma 3 1B')).toBeVisible()
  await expect(page.getByText('Recommended for this phone')).toBeVisible()
  await page.screenshot({ path: 'test-results/setup.png' })
  await page.getByRole('button', { name: /Download ·/ }).click()
  await expect(page.getByText('Getting Gemma ready')).toBeVisible()
  await expect(button('Memory')).toBeVisible()
  async function ask(text: string) {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
  }
  await button('Memory').click()
  await page.getByPlaceholder('Preferences, ongoing projects, names…').fill('Pepper the cat')
  await button('Save memory').click()
  await ask('Remember that the boat is purple')
  await expect(page.getByText('Saved to chat memory')).toBeVisible()
  await page.reload()
  await button('Open sidebar').click()
  await page.getByText('Remember that the boat is purple').click()
  await button('Memory').click()
  await expect(page.getByPlaceholder('Things to remember in this conversation…')).toHaveValue(
    'the boat is purple',
  )
  await page.screenshot({ path: 'test-results/memory.png' })
  await button('Close').click()
  await ask('What color is the boat?')
  const system = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('request')!)[0].content)
  expect(await system()).toMatch(/Pepper[\s\S]*purple/)
  await button('Temporary chat').click()
  await ask('What do you remember?')
  expect(await system()).not.toMatch(/Pepper|purple|Harmonia/)
})

test('automatic memory on upgrade, review, recall, undo, pause and removal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    if (!localStorage.getItem('lite.home'))
      localStorage.setItem(
        'lite.home',
        JSON.stringify({ name: 'Lyra', voice: 'Thoughtful', memory: 'Manual note', letters: [] }),
      )
    Object.assign(window, {
      LatticeAndroid: {
        state: () => JSON.stringify({ active: 'MEDIUM', models: [{ id: 'MEDIUM', label: '1B' }] }),
        stop: () => {},
        theme: () => {},
        generate: (json: string) => {
          const turns = JSON.parse(json)
          const review = turns[0].content.startsWith('Classify')
          if (!review) sessionStorage.setItem('system', turns[0].content)
          setTimeout(() => {
            window.latticeReply?.(
              'text',
              review ? (json.includes('pens') ? 'YES' : 'NO') : 'Regular model reply',
            )
            window.latticeReply?.('done', '')
          }, 40)
        },
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const system = () => page.evaluate(() => sessionStorage.getItem('system'))
  const learned = () => page.evaluate(() => JSON.parse(localStorage.getItem('lite.home')!).learned)
  const ask = async (text: string) => {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
    await expect(button('Send')).toBeVisible()
  }
  await ask('My name is Sana. My cat is named Pepper. I collect fountain pens.')
  await expect(button('Saved across chats')).toBeVisible()
  expect(await learned()).toEqual([
    'I collect fountain pens',
    'My cat is named Pepper',
    'My name is Sana',
  ])
  await page.reload()
  await ask('What is the name of my cat?')
  expect(await system()).toMatch(/Lyra[\s\S]*Pepper[\s\S]*Manual note/)
  await ask('My cat is called Maple.')
  expect(await learned()).not.toContain('My cat is named Pepper')
  await button('Undo').click()
  expect(await learned()).toContain('My cat is named Pepper')
  await ask('I use a borrowed pencil.')
  expect(await learned()).toHaveLength(3)
  await button('Memory').click()
  await page.screenshot({ path: 'test-results/automatic.png' })
  await button('Forget My cat is named Pepper').click()
  await page.getByRole('switch').click()
  await button('Save memory').click()
  await page.reload()
  await ask('I enjoy gardening.')
  expect(await system()).not.toMatch(/Sana|Pepper|pens/)
  expect(await learned()).toEqual(['I collect fountain pens', 'My name is Sana'])
  await button('Memory').click()
  await page.getByRole('switch').click()
  await button('Save memory').click()
  await button('Temporary chat').click()
  await ask('My name is Jacob.')
  expect(await system()).not.toMatch(/Sana|Lyra|pens|Manual/)
  expect(await learned()).toEqual(['I collect fountain pens', 'My name is Sana'])
  await button('Temporary chat').click()
  await ask('What do you know?')
  expect(await system()).toContain('Sana')
  expect(await system()).not.toContain('Pepper')
  await button('Memory').click()
  await button('Clear all').click()
  await button('Save memory').click()
  expect(await learned()).toEqual([])
})

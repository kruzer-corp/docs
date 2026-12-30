import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { createApp } from '../apps/api/server.mjs'
import { publish, root } from '../apps/publish.mjs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } })

let server, origin
const submissions = []

test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'krz-embed-'))
  publish(root, dir)
  const app = createApp({
    dir,
    origins: [],
    authenticate: async (token) =>
      token === 'Bearer autor' ? ['allow:oms:documentation:read:*', 'allow:oms:documentation:edit:*'] : [],
    editor: async (input) => {
      submissions.push(input)
      return { url: 'https://github.com/example/example/pull/1' }
    },
  })
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  origin = 'http://127.0.0.1:' + server.address().port
})

test.afterAll(() => server.close())

test('portal público permite busca e navegação e não recebe o acervo privado', async ({ page }) => {
  await page.goto(origin)
  await expect(page.getByRole('heading', { name: 'Como abrir um chamado', level: 1 })).toBeVisible()
  await page.getByRole('searchbox').fill('inexistente')
  await expect(page.getByText('Nenhum artigo encontrado.', { exact: false })).toBeVisible()
  await page.getByRole('searchbox').fill('boas praticas')
  await page
    .getByRole('navigation', { name: 'Artigos' })
    .getByRole('button', { name: /Boas práticas/ })
    .click()
  await expect(page.locator('article h1')).toHaveText(/Boas práticas/)
  await page.locator('kruzer-docs').evaluate((node) => node.setAttribute('collection', 'oms'))
  await expect(page.getByRole('alert')).toHaveText('Coleção indisponível.')
  await expect(page.locator('article')).toHaveCount(0)
})

test('tema, artigo avulso, busca e painel lateral usam o mesmo componente', async ({ page }) => {
  await page.goto(origin)
  const docs = page.locator('kruzer-docs')
  await docs.evaluate((el) => {
    el.style.setProperty('--docs-text', '#012345')
    el.setAttribute('mode', 'inline')
    el.setAttribute('article', 'suporte-boas-praticas')
  })
  await expect(docs.locator('article h1')).toHaveCSS('color', 'rgb(1, 35, 69)')
  await expect(docs.getByRole('searchbox')).toHaveCount(0)
  await docs.evaluate((el) => el.setAttribute('mode', 'search'))
  await expect(docs.getByRole('searchbox')).toBeVisible()
  await expect(docs.locator('article')).toHaveCount(0)
  await docs.evaluate((el) => el.setAttribute('mode', 'drawer'))
  await page.getByRole('button', { name: 'Ajuda' }).click()
  await expect(page.getByRole('dialog').locator('article h1')).toHaveText(/Boas práticas/)
  await page.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test('leitura autenticada e edição sem publicar a alteração', async ({ page }) => {
  await page.goto(origin)
  const docs = page.locator('kruzer-docs')
  await docs.evaluate((el) => {
    el.request = (path, init) =>
      fetch(path, { ...init, headers: { ...init?.headers, authorization: 'Bearer autor' } })
    el.setAttribute('collection', 'oms')
  })
  const q = docs.getByRole('searchbox')
  await q.fill('localizar um pedido')
  const nav = docs.getByRole('navigation', { name: 'Artigos' })
  await expect(nav.getByRole('button', { name: 'Fulfillment', exact: true })).toHaveCount(0)
  await nav.getByRole('button', { name: 'Como localizar um pedido' }).click()
  await expect(docs.locator('article h1')).toHaveText('Como localizar um pedido')
  await docs.getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Título').fill('Novo título')
  await page.getByRole('button', { name: 'Enviar para revisão' }).click()
  await expect(page.getByRole('link', { name: /Acompanhar revisão/ })).toBeVisible()
  expect(submissions).toHaveLength(1)
  expect(submissions[0].file).toBe('content/oms/localizar-pedido.md')
  expect(submissions[0].raw).toContain('Novo título')
  await page.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(docs.locator('article h1')).toHaveText('Como localizar um pedido')
})

test('a lista não encobre a leitura em telas pequenas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin)
  const menu = page.getByRole('button', { name: 'Todos os artigos' })
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await expect(
    page.getByRole('navigation', { name: 'Artigos' }).getByRole('button', { name: /Boas práticas/ }),
  ).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBeTruthy()
})

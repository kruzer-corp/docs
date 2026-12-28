import assert from 'node:assert/strict'
import { test } from 'node:test'
import { once } from 'node:events'
import { appendFileSync, cpSync, readFileSync, readdirSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { compile } from '../packages/catalog.mjs'
import { publish, root } from '../apps/publish.mjs'
import { createApp } from '../apps/api/server.mjs'
import { iamAccess, permits } from '../apps/api/access.mjs'
import { githubEditor } from '../apps/api/github.mjs'

const dir = mkdtempSync(join(tmpdir(), 'krz-api-'))
const fixture = mkdtempSync(join(tmpdir(), 'krz-fonte-'))
for (const path of ['collections.yml', 'content', 'oms', 'plataforma-kruzer', 'logo', 'packages', 'apps'])
  cpSync(join(root, path), join(fixture, path), { recursive: true })
appendFileSync(
  join(fixture, 'collections.yml'),
  '\n- {id: oms-agentes, name: Agentes, kind: agent, permission: "oms:documentation-agents", articles: []}\n',
)
mkdirSync(join(fixture, 'content/oms-agentes'))
writeFileSync(
  join(fixture, 'content/oms-agentes/consulta-de-pedidos.md'),
  '---\ntitle: Consulta de pedidos\n---\nTexto reservado ao agente.',
)
const { site } = publish(fixture, dir)
const reader = 'allow:oms:documentation:read:*'
const writer = 'allow:oms:documentation:edit:*'
const ai = 'allow:oms:documentation-agents:read:*'
const profiles = {
  reader: [reader],
  editor: [reader, writer],
  assistant: [reader, ai],
  admin: ['allow:*:*:*:*'],
}

async function listen(t, app) {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}

function docs(t, options = {}) {
  return listen(
    t,
    createApp({
      dir,
      agents: new Set(['suporte', 'oms', 'oms-agentes']),
      authenticate: async (auth) => profiles[auth?.slice(7)] ?? [],
      origins: ['https://oms.test'],
      editor: null,
      ...options,
    }),
  )
}

const auth = (profile) => ({ authorization: 'Bearer ' + profile })
const collection = '/api/v1/collections/oms'
const url = collection + '/articles/pedidos'

test('a CDN só recebe coleções liberadas e nunca as fontes editáveis', () => {
  assert.deepEqual(readdirSync(join(site, 'collections')), ['suporte.json'])
  const json = readFileSync(join(site, 'collections/suporte.json'), 'utf8')
  assert.equal(JSON.parse(json).articles.length, 2)
  assert.doesNotMatch(json, /"raw"|"file"|"revision"|reservado ao agente|#article\/pedidos/)
  assert.doesNotMatch(readFileSync(join(site, 'embed.js'), 'utf8'), /reservado ao agente|Bem-vindo ao Kruzer OMS/)
  assert.ok(
    compile('.')
      .find((c) => c.id === 'oms')
      .pages.every((a) => !a.html.includes('&lt;Card')),
  )
})

test('o publicador nega por padrão, rejeita links quebrados e não executa MDX', () => {
  const root = mkdtempSync(join(tmpdir(), 'krz-docs-'))
  mkdirSync(join(root, 'content', 'manual'), { recursive: true })
  writeFileSync(
    join(root, 'collections.yml'),
    '- {id: manual, name: Guia, kind: functional, permission: "docs:manual", articles: []}',
  )
  const write = (body) =>
    writeFileSync(join(root, 'content/manual/intro.md'), '---\ntitle: Guia\n---\n' + body)
  write('<script>alert(1)</script> [x](javascript:alert(1))')
  const [c] = compile(root)
  assert.equal(c.visibility, 'private')
  assert.doesNotMatch(c.pages[0].html, /<script|href="javascript:/)
  write('[link](#article/ausente)')
  assert.throws(() => compile(root), /Referência inválida/)
})

test('negação explícita e permissão limitada a um ID não concedem acesso amplo', () => {
  assert.ok(permits(['allow:oms:*:*:*'], 'oms:documentation:read'))
  assert.ok(!permits(['deny:oms:documentation:read:*', 'allow:*:*:*:*'], 'oms:documentation:read'))
  assert.ok(!permits(['allow:oms:documentation:read:123'], 'oms:documentation:read'))
  assert.ok(
    !permits(['allow:oms:documentation:read', 'deny:oms:documentation:read'], 'oms:documentation:read'),
  )
})

test('o catálogo do IAM gera permissões de leitura e edição para o módulo escolhido', async (t) => {
  const host = await docs(t)
  const preflight = await fetch(host + '/api/core/v1/permissions?module=oms', {
    method: 'OPTIONS',
    headers: {
      origin: 'https://oms.test',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'authorization,x-exemplo',
    },
  })
  assert.equal(preflight.status, 204)
  assert.match(preflight.headers.get('access-control-allow-headers'), /x-exemplo/i)
  const response = await fetch(host + '/api/core/v1/permissions?module=oms', { headers: auth('admin') })
  const catalog = await response.json()
  assert.deepEqual(Object.keys(catalog), [
    'oms:documentation',
    'oms:documentation-technical',
    'oms:documentation-agents',
  ])
  const actions = Object.keys(catalog['oms:documentation'].actions)
  assert.deepEqual(actions, ['oms:documentation:read', 'oms:documentation:edit'])
  const rules = actions.map((action) => 'allow:' + action)
  assert.ok(permits(rules, 'oms:documentation:read'))
  assert.ok(permits(rules, 'oms:documentation:edit'))
  assert.ok(!permits(rules, 'oms:documentation-agents:read'))
})

test('anônimo não recebe títulos, busca, URLs diretas nem catálogo interno', async (t) => {
  const host = await docs(t)
  assert.deepEqual(
    (await (await fetch(host + '/api/v1/collections')).json()).map((c) => c.id),
    ['suporte'],
  )
  for (const path of [
    url,
    collection + '?q=pedido',
    '/catalog.json',
    '/oms/pedidos.mdx',
    '/collections/oms.json',
    '/api/v1/collections/oms-agentes',
  ]) {
    const r = await fetch(host + path)
    assert.equal(r.status, 404, path)
    assert.doesNotMatch(await r.text(), /reservado ao agente|Fulfillment/)
  }
  assert.equal((await fetch(host + '/api/core/v1/permissions')).status, 401)
})

test('o cluster consulta a saúde e o portal em HTTPS reconhece a própria origem', async (t) => {
  const host = await docs(t)
  const health = await fetch(host + '/health')
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { status: 'ok' })
  const vazio = await docs(t, { dir: mkdtempSync(join(tmpdir(), 'krz-vazio-')) })
  assert.equal((await fetch(vazio + '/health')).status, 503)
  const origin = host.replace('http:', 'https:')
  const portal = { origin, 'x-forwarded-proto': 'https' }
  assert.equal((await fetch(host + '/api/v1/collections', { headers: portal })).status, 200)
  assert.equal((await fetch(host + '/api/v1/collections', { headers: { origin } })).status, 403)
})

test('a sessão de leitura só acessa os guias funcionais e a busca ignora acentos', async (t) => {
  const host = await docs(t)
  const headers = auth('reader')
  const result = await fetch(host + collection + '?q=devolucoes', { headers })
  assert.match(result.headers.get('cache-control'), /no-store/)
  const pages = (await result.json()).articles
  assert.equal(pages[0].slug, 'trocas-e-devolucoes')
  const data = await (await fetch(host + url, { headers })).json()
  assert.equal(data.title, 'Pedidos')
  assert.match(data.html, /href="#article\/fulfillment"/)
  assert.doesNotMatch(data.html, /href="#article\/webhooks"/)
  assert.equal(data.source, undefined)
  for (const id of ['oms-tecnica', 'oms-agentes'])
    assert.equal((await fetch(host + collection.replace('oms', id), { headers })).status, 404)
  assert.equal(
    (await fetch(host + url, { headers: { ...headers, origin: 'https://fora.test' } })).status,
    403,
  )
  assert.equal(
    (await fetch(host + url, { headers: { ...headers, origin: 'https://oms.test' } })).headers.get(
      'access-control-allow-origin',
    ),
    'https://oms.test',
  )
})

test('IAM exige troca do token de agente e consulta o perfil em cada chamada', async (t) => {
  const iam = express()
  const calls = []
  iam.post('/troca', (req, res) => {
    calls.push(req.get('authorization'))
    res.json({ token: 'curto' })
  })
  iam.get('/perfil', (req, res) => {
    calls.push(req.get('authorization'))
    if (req.get('authorization') === 'Bearer expirado') return res.sendStatus(401)
    res.json({ permissions: [reader] })
  })
  const host = await listen(t, iam)
  const access = iamAccess({ profile: host + '/perfil', exchange: host + '/troca' })
  await assert.rejects(iamAccess({ profile: host + '/perfil' })('Bearer mcp', true), { status: 503 })
  assert.deepEqual(await access('Bearer mcp', true), [reader])
  assert.deepEqual(await access('Bearer user'), [reader])
  await assert.rejects(access('Bearer expirado'), { status: 401 })
  assert.deepEqual(calls, ['Bearer mcp', 'Bearer curto', 'Bearer user', 'Bearer expirado'])
})

test('edição exige permissão e controle de versão e não publica sem revisão', async (t) => {
  const sent = []
  const host = await docs(t, {
    editor: async (data) => {
      sent.push(data)
      return { url: 'https://github.com/test/pr/1' }
    },
  })
  const propose = (user, data) =>
    fetch(host + collection + '/proposals', {
      method: 'POST',
      headers: { ...auth(user), 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
  const input = { slug: 'pedidos', title: 'Pedidos', body: 'Texto novo' }
  assert.equal((await propose('reader', input)).status, 403)
  assert.equal((await propose('editor', input)).status, 409)
  assert.equal((await propose('editor', { ...input, slug: '../outro' })).status, 400)
  assert.equal((await propose('editor', { ...input, visibility: 'public' })).status, 400)
  const page = await (await fetch(host + url, { headers: auth('editor') })).json()
  assert.equal((await propose('editor', { ...input, revision: page.revision })).status, 201)
  assert.equal((await propose('editor', { ...input, slug: 'novo' })).status, 201)
  assert.deepEqual(
    sent.map((change) => change.file),
    ['oms/pedidos.mdx', 'content/oms/novo.md'],
  )
  assert.equal((await (await fetch(host + url, { headers: auth('editor') })).json()).revision, page.revision)
})

test('nenhuma proposta sai para um repositório público', async () => {
  const calls = []
  const editor = githubEditor('org/repo', 'test', async (url, options) => {
    calls.push(options.method)
    return Response.json({ visibility: 'public' })
  })
  await assert.rejects(editor({}), { status: 403 })
  assert.deepEqual(calls, ['GET'])
})

test('GitHub grava em branch de proposta e abre PR sem fazer merge', async () => {
  const calls = []
  const replies = [
    { visibility: 'private', default_branch: 'main' },
    { object: { sha: 'sha' } },
    null,
    {},
    {},
    { html_url: 'https://github.com/org/repo/pull/1' },
  ]
  const editor = githubEditor('org/repo', 'test', async (url, options) => {
    calls.push([url, options.method, options.body && JSON.parse(options.body)])
    const value = replies.shift()
    return value === null ? new Response('', { status: 404 }) : Response.json(value)
  })
  const result = await editor({ file: 'content/oms/teste.md', title: 'Artigo', raw: 'exemplo' })
  assert.match(result.url, /pull\/1$/)
  assert.equal(calls[5][2].base, 'main')
  assert.match(calls[4][2].branch, /^docs\//)
  assert.equal(calls[4][2].branch, calls[5][2].head)
})

test('MCP aplica a interseção dos acessos, devolve a fonte e isola sessões', async (t) => {
  const host = await docs(t, { editor: async () => ({ url: 'https://github.com/org/repo/pull/2' }) })
  const clientFor = async (profile) => {
    const client = new Client({ name: 'teste', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(host + '/mcp'), { requestInit: { headers: auth(profile) } }),
    )
    t.after(() => client.close())
    return client
  }
  const [user, agent, admin] = await Promise.all(['reader', 'assistant', 'admin'].map(clientFor))
  const read = (client) =>
    client.callTool({
      name: 'docs_read',
      arguments: { collection: 'oms-agentes', slug: 'consulta-de-pedidos' },
    })
  assert.equal((await read(user)).isError, true)
  assert.match((await read(agent)).content[0].text, /reservado ao agente/)
  assert.doesNotMatch(
    JSON.stringify(await admin.callTool({ name: 'docs_collections', arguments: {} })),
    /oms-tecnica/,
  )
  const search = await agent.callTool({
    name: 'docs_search',
    arguments: { query: 'pedidos', kind: 'functional' },
  })
  assert.match(search.content[0].text, /\/oms\/help\/pedidos/)
  assert.doesNotMatch(search.content[0].text, /oms-agentes/)
  assert.ok(!(await user.listTools()).tools.some((t) => t.name === 'docs_propose'))
  assert.ok((await admin.listTools()).tools.some((t) => t.name === 'docs_propose'))
  const article = JSON.parse((await read(admin)).content[0].text)
  const input = {
    collection: 'oms-agentes',
    slug: 'consulta-de-pedidos',
    title: article.title,
    body: article.editSource + ' Texto revisado.',
  }
  const propose = (args) => admin.callTool({ name: 'docs_propose', arguments: args })
  assert.ok((await propose(input)).isError)
  const result = await propose({ ...input, revision: article.revision })
  assert.equal(JSON.parse(result.content[0].text).url, 'https://github.com/org/repo/pull/2')
  assert.equal((await read(user)).isError, true)
})

test('a publicação troca a versão sem reiniciar o leitor e isola a imagem e a busca', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'krz-release-'))
  for (const path of ['logo/light.svg', 'packages/embed.js', 'apps/index.html']) cpSync(path, join(dir, path))
  mkdirSync(join(dir, 'content/oms/images'), { recursive: true })
  writeFileSync(join(dir, 'content/oms/images/exemplo.png'), 'imagem de teste')
  writeFileSync(
    join(dir, 'collections.yml'),
    '- {id: oms, name: Guias, kind: functional, permission: "oms:documentation", articles: []}',
  )
  const file = join(dir, 'content/oms/intro.md')
  const change = (body) => writeFileSync(file, '---\ntitle: Guia\n---\n' + body)
  change('Artigo anterior')
  const first = publish(dir)
  const host = await docs(t, { dir })
  const get = async () =>
    (await fetch(host + collection + '/articles/intro', { headers: auth('reader') })).json()
  assert.equal((await get()).markdown, 'Artigo anterior')
  change('Artigo novo\n\n![Demonstração](/images/exemplo.png)')
  const next = publish(dir)
  assert.notEqual(first.release, next.release)
  assert.match((await get()).html, /data:image\/png;base64,/)
  assert.deepEqual(readdirSync(join(next.site, 'collections')), [])
  assert.equal((await fetch(host + '/images/exemplo.png')).status, 404)
  const results = await (await fetch(host + collection + '?q=anterior', { headers: auth('reader') })).json()
  assert.equal(results.articles.length, 0)
  change('[erro](#article/inexistente)')
  assert.throws(() => publish(dir), /Referência inválida/)
  assert.match((await get()).markdown, /Artigo novo/)
})

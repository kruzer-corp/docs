import express from 'express'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ZodError } from 'zod'
import { root } from '../publish.mjs'
import { serveMcp } from '../mcp.mjs'
import { HttpError, iamAccess, scopeFor } from './access.mjs'
import { describe, findCollection, list, read, propose } from './articles.mjs'
import { githubEditor } from './github.mjs'

function releaseLoader(dir) {
  const dist = join(dir, '.dist')
  let cache
  return async () => {
    const active = (await readFile(join(dist, 'current'), 'utf8')).trim()
    if (!/^[a-f0-9]{16}$/.test(active)) throw new Error('Versão inválida')
    if (cache?.active === active) return cache
    const folder = join(dist, 'releases', active)
    cache = {
      active,
      collections: JSON.parse(await readFile(join(folder, 'catalog.json'), 'utf8')),
      serve: express.static(join(folder, 'public'), { redirect: false, dotfiles: 'deny' }),
    }
    return cache
  }
}

export function createApp({
  dir = root,
  authenticate = iamAccess({
    profile: process.env.IAM_PROFILE_URL,
    exchange: process.env.IAM_AGENT_TOKEN_URL,
  }),
  origins = (process.env.DOCS_ORIGINS ?? '').split(',').filter(Boolean),
  agents = new Set((process.env.DOCS_MCP_COLLECTIONS ?? 'suporte,oms').split(',')),
  editor = githubEditor(process.env.DOCS_REPOSITORY, process.env.DOCS_GITHUB_TOKEN),
} = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.set('trust proxy', 1)
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'no-referrer')
    if (req.path === '/embed.js' || req.path.startsWith('/collections/')) {
      res.set('Access-Control-Allow-Origin', '*')
    } else {
      res.set('Cache-Control', 'private, no-store')
      res.vary('Origin')
      res.vary('Authorization')
      const origin = req.get('origin')
      if (origin && origins.includes(origin)) {
        res.set('Access-Control-Allow-Origin', origin)
        res.set(
          'Access-Control-Allow-Headers',
          req.get('access-control-request-headers') ?? 'Authorization, Content-Type',
        )
        res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      } else if (origin && origin !== req.protocol + '://' + req.get('host')) {
        return res.sendStatus(403)
      }
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })
  const current = releaseLoader(dir)
  app.get('/health', async (_req, res) => {
    await current()
    res.json({ status: 'ok' })
  })
  app.use(async (req, res, next) => {
    const release = await current()
    req.collections = release.collections
    release.serve(req, res, next)
  })
  app.use(express.json({ limit: '160kb' }))

  async function visible(req, isAgent = false) {
    const permissions = await authenticate(req.get('authorization'), isAgent)
    return scopeFor(req.collections, permissions, isAgent ? agents : null, editor)
  }

  app.get('/api/core/v1/permissions', async (req, res) => {
    if (!req.get('authorization')) throw new HttpError(401, 'Sessão obrigatória')
    await authenticate(req.get('authorization'))
    const module = req.query.module
    const catalog = req.collections.filter(
      (c) => module === undefined || c.permission.split(':')[0] === module,
    )
    res.json(
      Object.fromEntries(
        catalog.map((c) => [
          c.permission,
          {
            label: c.name,
            actions: {
              [c.permission + ':read']: 'Consultar artigos',
              [c.permission + ':edit']: 'Propor alterações',
            },
          },
        ]),
      ),
    )
  })

  const path = '/api/v1/collections'
  app.get(path, async (req, res) => res.json((await visible(req)).map(describe)))
  const collection = async (req) => findCollection(await visible(req), req.params.id)
  app.get(path + '/:id', async (req, res) => res.json(list(await collection(req), req.query.q)))
  app.get(path + '/:id/articles/:slug', async (req, res) =>
    res.json(read(await collection(req), req.params.slug)),
  )
  app.post(path + '/:id/proposals', async (req, res) => {
    const result = await propose(await collection(req), req.body, editor)
    res.status(201).json(result)
  })

  app.post('/mcp', async (req, res) => serveMcp(req, res, await visible(req, true), editor))
  app.all('/mcp', (_req, res) => res.sendStatus(405))
  app.use((_req, res) => res.status(404).json({ message: 'Página não encontrada' }))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message })
    if (err instanceof ZodError || err.status === 400 || err.status === 413) {
      return res.status(err.status ?? 400).json({ message: 'Verifique os dados enviados.' })
    }
    res.status(503).json({ message: 'Serviço temporariamente indisponível.' })
  })
  return app
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4400)
  const server = createApp().listen(port, process.env.HOST ?? '127.0.0.1', () =>
    console.log('Kruzer Docs na porta', port),
  )
  process.once('SIGTERM', () => server.close())
}

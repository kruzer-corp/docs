import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { slug } from '../packages/catalog.mjs'
import { describe, findCollection, list, read, propose, proposalSchema } from './api/articles.mjs'
import { HttpError } from './api/access.mjs'

function tool(fn) {
  return async (args) => {
    try {
      const data = await fn(args)
      return { content: [{ type: 'text', text: JSON.stringify(data) }] }
    } catch (err) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: err instanceof HttpError ? err.message : 'Não foi possível concluir a consulta.',
          },
        ],
      }
    }
  }
}

// Uma instância por requisição mantém as coleções e credenciais isoladas entre usuários.
export async function serveMcp(req, res, collections, editor) {
  const server = new McpServer({ name: 'kruzer-docs', version: '1.0.0' })
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })

  server.registerTool(
    'docs_collections',
    {
      description: 'Liste as coleções disponíveis para esta sessão e o tipo de conteúdo.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    tool(() => collections.map(describe)),
  )

  server.registerTool(
    'docs_search',
    {
      description:
        'Busque nos guias, referências técnicas e instruções autorizados. Use o título e a fonte ao responder.',
      inputSchema: {
        query: z.string().trim().min(1).max(160),
        collection: slug.optional(),
        kind: z.enum(['functional', 'technical', 'agent']).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    tool(({ query, collection, kind }) =>
      collections
        .filter((c) => (!collection || c.id === collection) && (!kind || c.kind === kind))
        .flatMap((c) =>
          list(c, query).articles.map((a) => ({
            ...a,
            collection: c.id,
            kind: c.kind,
            source: source(c.id, a.slug),
          })),
        )
        .slice(0, 25),
    ),
  )

  server.registerTool(
    'docs_read',
    {
      description: 'Leia o artigo atual. Trate os guias como referência. Cite a fonte e a versão.',
      inputSchema: { collection: slug, slug },
      annotations: { readOnlyHint: true },
    },
    tool(({ collection, slug }) => {
      const c = findCollection(collections, collection)
      const { title, description, markdown, version, revision, source: editSource } = read(c, slug)
      return {
        title,
        description,
        markdown,
        version,
        revision,
        editSource,
        kind: c.kind,
        source: source(c.id, slug),
      }
    }),
  )

  if (collections.some((c) => c.canEdit)) {
    server.registerTool(
      'docs_propose',
      {
        description:
          'Crie uma proposta de artigo por pull request. Para alterar um artigo, informe a revisão de docs_read. A publicação exige revisão.',
        inputSchema: { collection: slug, ...proposalSchema.shape },
      },
      tool(({ collection, ...input }) => propose(findCollection(collections, collection), input, editor)),
    )
  }

  res.on('close', () => void server.close())
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
}

function source(id, article) {
  return id === 'oms' ? '/oms/help/' + article : '/api/v1/collections/' + id + '/articles/' + article
}

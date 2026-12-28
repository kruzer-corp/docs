import { z } from 'zod'
import { parse, stringify } from 'yaml'
import { slug, normalize, view, summary } from '../../packages/catalog.mjs'
import { HttpError } from './access.mjs'

export const proposalSchema = z
  .object({
    slug,
    title: z.string().trim().min(1).max(180),
    description: z.string().trim().max(600).default(''),
    body: z.string().trim().min(1).max(100000),
    revision: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict()

export function findCollection(visible, id) {
  const c = visible.find((c) => c.id === id)
  if (!c) throw new HttpError(404, 'Coleção não encontrada')
  return c
}

export function describe({ id, name, kind, version, canEdit }) {
  return { id, name, kind, version, canEdit }
}

export function list(c, query) {
  const q = normalize(
    z
      .string()
      .trim()
      .max(160)
      .parse(query ?? ''),
  )
  const items = c.pages.filter((p) => !q || p.search.includes(q))
  if (q) items.sort((a, b) => Number(normalize(b.title).includes(q)) - Number(normalize(a.title).includes(q)))
  return { ...describe(c), articles: items.map(summary) }
}

function splitSource(raw) {
  const [, meta, body] = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  return { meta: parse(meta), body: body.trim() }
}

export function read(c, key) {
  const page = c.pages.find((p) => p.slug === key)
  if (!page) throw new HttpError(404, 'Artigo não encontrado')
  const result = { ...view(page), version: c.version }
  if (c.canEdit) {
    result.source = splitSource(page.raw).body
    result.revision = page.revision
  }
  return result
}

export async function propose(c, input, createPR) {
  if (!c.canEdit || !createPR) throw new HttpError(403, 'Edição indisponível')
  const { slug, title, description, body, revision } = proposalSchema.parse(input)
  const page = c.pages.find((p) => p.slug === slug)
  if (page?.revision !== revision)
    throw new HttpError(409, 'O artigo mudou. Reabra a versão atual antes de editar.')
  const metadata = page ? splitSource(page.raw).meta : {}
  const raw = '---\n' + stringify({ ...metadata, title, description }) + '---\n\n' + body + '\n'
  const file = page?.file ?? 'content/' + c.id + '/' + slug + '.md'
  return createPR({ file, raw, revision, title: 'docs(' + c.id + '): ' + slug })
}

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import MarkdownIt from 'markdown-it'
import { parse } from 'yaml'
import { z } from 'zod'

export const slug = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const collection = z
  .object({
    id: slug,
    name: z.string().min(1),
    permission: z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/),
    kind: z.enum(['functional', 'technical', 'agent']),
    visibility: z.enum(['public', 'private']).default('private'),
    articles: z.array(z.string().regex(/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.mdx?$/)),
  })
  .strict()

export const digest = (value) => createHash('sha256').update(value).digest('hex')
export const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()

const md = new MarkdownIt({ html: false })
md.validateLink = (url) => /^(https:\/\/|#|\/(?!\/))/.test(url)
// A imagem segue na mesma resposta autorizada do artigo. Não há URL pública para a mídia privada.
md.renderer.rules.image = (tokens, i, options, env, renderer) => {
  const token = tokens[i]
  const file = token.attrGet('src')
  const match = /^\/images\/([a-z0-9-]+)\.(png|jpe?g|webp)$/i.exec(file)
  if (!match) throw new Error('Use uma imagem local da coleção em ' + env.file)
  const dir = join(env.root, 'content', env.id, 'images')
  const path = realpathSync(join(dir, basename(file)))
  if (path !== join(realpathSync(env.root), 'content', env.id, 'images', basename(file))) {
    throw new Error('Imagem fora da coleção')
  }
  const data = readFileSync(path)
  if (data.length > 1024 * 1024) throw new Error('Imagem acima de 1 MB em ' + env.file)
  const type = match[2].toLowerCase().replace(/^jpg$/, 'jpeg')
  token.attrSet('src', 'data:image/' + type + ';base64,' + data.toString('base64'))
  token.attrSet('alt', token.content)
  return renderer.renderToken(tokens, i, options)
}

function source(root, file) {
  const path = realpathSync(join(root, file))
  if (path !== join(realpathSync(root), file))
    throw new Error('A fonte deve ser um arquivo da coleção, sem links simbólicos')
  return readFileSync(path, 'utf8')
}

// Os arquivos antigos usam componentes do Mintlify. Converta só o vocabulário conhecido,
// sem importar MDX como JavaScript nem executar o conteúdo enviado pelo editor.
function markdown(body, links) {
  return body
    .replace(/<Card title="([^"]+)"([^>]*)>([\s\S]*?)<\/Card>/g, (_, title, attrs, text) => {
      const href = attrs.match(/href="([^"]+)"/)?.[1]
      const link = links.get(href)
      if (href && !link) return ''
      return (
        '\n- ' + (link ? '[' + title + '](#article/' + link + ')' : '**' + title + '**') + ' — ' + text.trim()
      )
    })
    .replace(/^ *<(?:Step|Accordion) title="([^"]+)"[^>]*> *$/gm, '\n### $1\n')
    .replace(/^ *<\/?(?:Note|Tip|Warning|CardGroup|AccordionGroup|Accordion|Steps|Step)(?: [^>]*)?> *$/gm, '')
    .replace(/\n## Próximos Passos\s*$/i, '')
    .replace(/\]\(\/([a-z0-9/-]+)\)/g, (_, path) => {
      const local = links.get('/' + path)
      if (local) return '](#article/' + local + ')'
      return '](https://docs.kruzer.ai/' + path + ')'
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function article(root, file, links, id) {
  const raw = source(root, file)
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!match) throw new Error('Cabeçalho ausente em ' + file)
  const { title, description } = z
    .object({
      title: z.string().min(1),
      description: z.string().default(''),
    })
    .parse(parse(match[1]))
  const body = markdown(match[2], links)
  if (!body) throw new Error('Artigo vazio em ' + file)
  return {
    slug: slug.parse(basename(file, extname(file))),
    title,
    description,
    markdown: body,
    html: md.render(body, { root, file, id }),
    revision: digest(raw),
    search: normalize([title, description, body].join(' ')),
    file,
    raw,
  }
}

export function compile(root) {
  const defs = z
    .array(collection)
    .nonempty()
    .parse(parse(source(root, 'collections.yml')))
  const paths = new Set()
  const ids = new Set()
  return defs.map(({ articles, ...meta }) => {
    if (ids.has(meta.id)) throw new Error('Coleção repetida ' + meta.id)
    ids.add(meta.id)
    const dir = 'content/' + meta.id
    const more = existsSync(join(root, dir))
      ? readdirSync(join(root, dir))
          .filter((file) => file.endsWith('.md'))
          .sort()
          .map((name) => dir + '/' + name)
      : []
    const files = [...articles, ...more]
    const links = new Map()
    const slugs = new Set()
    for (const file of files) {
      const key = basename(file, extname(file))
      if (paths.has(file) || slugs.has(key)) throw new Error('Artigo repetido ' + file)
      paths.add(file)
      slugs.add(key)
      links.set('/' + file.replace(/\.mdx?$/, ''), key)
    }
    const pages = files.map((file) => article(root, file, links, meta.id))
    if (!pages.length) throw new Error('Coleção sem artigos ' + meta.id)
    for (const page of pages) {
      for (const [, target] of page.markdown.matchAll(/\]\(#article\/([^)]+)\)/g)) {
        if (!slugs.has(target)) throw new Error('Referência inválida em ' + page.file + ' → ' + target)
      }
    }
    const version = digest(JSON.stringify([meta, pages])).slice(0, 16)
    return { ...meta, version, pages }
  })
}

export function summary({ slug, title, description }) {
  return { slug, title, description }
}

export function view(page) {
  return { ...summary(page), markdown: page.markdown, html: page.html }
}

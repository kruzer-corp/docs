import { randomUUID } from 'node:crypto'
import { digest } from '../../packages/catalog.mjs'
import { HttpError } from './access.mjs'

export function githubEditor(repo, token, send = fetch) {
  if (!repo || !token) return null
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Repositório inválido')

  async function request(path, method = 'GET', data) {
    const response = await send('https://api.github.com/repos/' + repo + path, {
      method,
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
      },
      body: data && JSON.stringify(data),
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (method === 'GET' && path.startsWith('/contents/') && response.status === 404) return null
    if (!response.ok) throw new HttpError(502, 'O GitHub não conseguiu processar a proposta.')
    return response.json()
  }

  return async ({ file, raw, revision, title }) => {
    const info = await request('')
    if (info.visibility !== 'private')
      throw new HttpError(403, 'O repositório de edição precisa ser privado.')
    const base = info.default_branch
    const { object } = await request('/git/ref/heads/' + base)
    const previous = await request('/contents/' + file + '?ref=' + object.sha)
    const current = previous && digest(Buffer.from(previous.content, 'base64'))
    if ((current ?? undefined) !== revision) throw new HttpError(409, 'O Git já tem outra versão do artigo.')
    const head = 'docs/' + randomUUID()
    await request('/git/refs', 'POST', { ref: 'refs/heads/' + head, sha: object.sha })
    await request('/contents/' + file, 'PUT', {
      message: title,
      branch: head,
      sha: previous?.sha,
      content: Buffer.from(raw).toString('base64'),
    })
    const pr = await request('/pulls', 'POST', { head, base, title })
    return { url: pr.html_url }
  }
}

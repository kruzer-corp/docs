export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function permits(permissions, required) {
  const target = required.split(':')
  let allowed = false
  for (const rule of permissions) {
    if (typeof rule !== 'string') continue
    const [effect, ...parts] = rule.split(':')
    // O IAM pode omitir o último campo quando a permissão vale para todos os registros.
    if (parts.length !== 3 && !(parts.length === 4 && parts[3] === '*')) continue
    if (!target.every((part, i) => parts[i] === '*' || parts[i] === part)) continue
    if (effect === 'deny') return false
    if (effect === 'allow') allowed = true
  }
  return allowed
}

export function trustedUrl(input) {
  const url = new URL(input)
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
  ) {
    throw new Error('A origem deve usar HTTPS')
  }
  return url.href.replace(/\/$/, '')
}

export function iamAccess({ profile, exchange } = {}) {
  const profileUrl = profile && trustedUrl(profile)
  const exchangeUrl = exchange && trustedUrl(exchange)
  return async (authorization, isAgent = false) => {
    if (!authorization) return []
    if (!/^Bearer \S+$/i.test(authorization)) throw new HttpError(401, 'Sessão inválida')
    if (!profileUrl || (isAgent && !exchangeUrl)) throw new HttpError(503, 'IAM indisponível')
    async function request(url, method) {
      const r = await fetch(url, {
        method,
        headers: { authorization, accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      })
      if (r.status === 401 || r.status === 403) throw new HttpError(r.status, 'Sessão recusada')
      if (!r.ok) throw new HttpError(503, 'IAM indisponível')
      return r.json()
    }
    if (isAgent) {
      const { token } = await request(exchangeUrl, 'POST')
      if (!token || typeof token !== 'string') throw new HttpError(401, 'Token MCP inválido')
      authorization = 'Bearer ' + token
    }
    const user = await request(profileUrl, 'GET')
    if (user.enabled === false || !Array.isArray(user.permissions)) throw new HttpError(403, 'Sem acesso')
    return user.permissions
  }
}

export function scopeFor(collections, permissions, agentCollections, editor) {
  return collections
    .filter((c) => {
      if (agentCollections && !agentCollections.has(c.id)) return false
      return c.visibility === 'public' || permits(permissions, c.permission + ':read')
    })
    .map((c) => ({
      ...c,
      canEdit: Boolean(editor) && permits(permissions, c.permission + ':edit'),
    }))
}

;(() => {
  if (customElements.get('kruzer-docs')) return
  const base = new URL('.', document.currentScript.src)
  const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
  const normalize = (text) =>
    text
      .normalize('NFD')
      .replace(/\p{Mark}/gu, '')
      .toLowerCase()
  const el = (name, text, attrs = {}) => {
    const node = document.createElement(name)
    if (text) node.textContent = text
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
    return node
  }
  const button = (label, click, attrs) => {
    const node = el('button', label, { type: 'button', ...attrs })
    node.onclick = click
    return node
  }
  const styles = /* CSS */ `
    :host {
      --kd-accent: var(--docs-primary, #3151ce);
      --kd-fg: var(--docs-text, #202943);
      --kd-bg: var(--docs-background, #fff);
      --kd-line: var(--docs-border, #dfe5ef);
      --kd-muted: var(--docs-muted, #586882);
      --kd-soft: var(--docs-subtle, #f4f6fa);
      --kd-radius: var(--docs-border-radius, 10px);
      display: block;
      container: docs / inline-size;
      color: var(--kd-fg);
      font-family: var(--docs-font-family, inherit);
    }
    * {
      box-sizing: border-box;
    }
    .layout,
    dialog {
      font-family: var(--docs-font-family, inherit);
      font-size: 15px;
      line-height: 1.65;
    }
    button,
    input,
    textarea {
      font: inherit;
      color: inherit;
    }
    button {
      border: none;
      background: none;
      cursor: pointer;
      text-align: left;
      padding: 0;
    }
    button:focus-visible,
    a:focus-visible,
    input:focus-visible,
    textarea:focus-visible {
      outline: 2px solid var(--kd-accent);
      outline-offset: 2px;
    }
    button:disabled {
      cursor: wait;
      opacity: 0.55;
    }
    input,
    textarea {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--kd-line);
      border-radius: var(--kd-radius);
      background: var(--kd-bg);
    }
    .layout {
      display: grid;
      grid-template-columns: 260px minmax(0, 1fr) 193px;
      gap: clamp(22px, 3cqw, 54px);
      align-items: start;
    }
    .nav,
    .index {
      position: sticky;
      top: 16px;
      max-height: calc(100vh - 154px);
      overflow: auto;
      padding: 4px 4px 10px;
    }
    .articles-toggle {
      display: none;
    }
    .nav input {
      height: 42px;
      font-size: 14px;
      padding-left: 39px;
    }
    .search {
      position: relative;
      display: block;
    }
    .search svg {
      position: absolute;
      left: 13px;
      top: 12px;
      color: var(--kd-muted);
    }
    .caption {
      margin: 27px 0 10px;
      font-size: 12px;
      line-height: 1.4;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--kd-muted);
    }
    .links button,
    .index button {
      display: block;
      width: 100%;
      padding: 9px 13px;
      font-size: 14px;
      line-height: 1.45;
      color: var(--kd-muted);
      border-radius: var(--kd-radius);
    }
    .links button + button {
      margin-top: 3px;
    }
    button:hover {
      color: var(--kd-accent);
    }
    .links button:hover,
    .index button:hover {
      background: var(--kd-soft);
      color: var(--kd-fg);
    }
    .links button[aria-current] {
      color: var(--kd-accent);
      background: color-mix(in srgb, var(--kd-accent) 10%, var(--kd-bg));
      font-weight: 650;
    }
    article {
      min-width: 0;
      overflow-wrap: anywhere;
      margin: 0 auto;
      max-width: 800px;
      width: 100%;
      padding: 4px 0 24px;
    }
    .byline {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 650;
      color: var(--kd-accent);
    }
    h1,
    h2,
    h3,
    h4 {
      color: var(--kd-fg);
      letter-spacing: -0.027em;
      line-height: 1.25;
      scroll-margin-top: 22px;
    }
    h1 {
      font-size: clamp(26px, 3cqw, 38px);
      margin: 16px 0 10px;
    }
    h2 {
      font-size: 23px;
      margin: 32px 0 14px;
    }
    h3 {
      font-size: 18px;
      margin: 28px 0 8px;
    }
    p {
      margin: 0 0 16px;
    }
    .lead {
      color: var(--kd-muted);
      font-size: 17px;
      line-height: 1.5;
      margin: 0 0 24px;
      padding-bottom: 23px;
      border-bottom: 1px solid var(--kd-line);
    }
    .body {
      line-height: 1.78;
    }
    .body img {
      max-width: 100%;
      height: auto;
      border-radius: var(--kd-radius);
    }
    ul,
    ol {
      padding-left: 22px;
    }
    li {
      margin: 8px 0;
    }
    li::marker {
      color: var(--kd-accent);
    }
    a {
      color: var(--kd-accent);
      text-underline-offset: 3px;
    }
    a:hover {
      text-decoration-thickness: 2px;
    }
    pre,
    code {
      font-size: 13px;
      border-radius: 5px;
      background: var(--kd-soft);
      padding: 3px 5px;
    }
    pre {
      max-width: 100%;
      overflow: auto;
      padding: 16px;
    }
    pre code {
      padding: 0;
    }
    hr {
      border: 0;
      border-top: 1px solid var(--kd-line);
      margin: 28px 0;
    }
    table {
      display: block;
      overflow-x: auto;
      border-collapse: collapse;
      font-size: 14px;
    }
    th,
    td {
      padding: 9px 14px;
      border: 1px solid var(--kd-line);
      text-align: left;
    }
    th {
      background: var(--kd-soft);
    }
    .index .caption {
      margin: 2px 0 14px;
    }
    .index button {
      border-radius: 0;
      border-left: 2px solid var(--kd-line);
      font-size: 13px;
      padding: 7px 14px;
    }
    .index button:hover {
      border-color: var(--kd-accent);
      background: none;
    }
    footer {
      display: flex;
      justify-content: space-between;
      gap: 18px;
      align-items: center;
      border-top: 1px solid var(--kd-line);
      padding: 22px 0;
      margin-top: 34px;
    }
    footer button {
      font-size: 14px;
      font-weight: 600;
      color: var(--kd-accent);
    }
    .action {
      padding: 8px 14px;
      border: 1px solid var(--kd-line);
      border-radius: var(--kd-radius);
      font-size: 14px;
      font-weight: 600;
    }
    .primary {
      background: var(--kd-accent);
      border-color: var(--kd-accent);
      color: white;
    }
    .primary:hover {
      color: white;
      filter: brightness(0.94);
    }
    .notice {
      color: var(--kd-muted);
      font-size: 14px;
      line-height: 1.5;
      margin: 16px 0;
    }
    dialog {
      width: min(700px, 94vw);
      max-height: 90vh;
      overflow: auto;
      background: var(--kd-bg);
      color: var(--kd-fg);
      padding: 22px 28px;
      border: 1px solid var(--kd-line);
      border-radius: var(--kd-radius);
    }
    dialog::backdrop {
      background: rgba(12, 21, 45, 0.35);
    }
    dialog label {
      display: block;
      margin: 14px 0 6px;
      font-weight: 600;
      font-size: 14px;
    }
    dialog input,
    dialog textarea {
      display: block;
      margin-top: 4px;
      font-weight: 400;
    }
    dialog textarea {
      font: 14px/1.6 monospace;
      resize: vertical;
    }
    .sheet {
      height: 100vh;
      max-height: none;
      max-width: 100vw;
      width: min(680px, 100vw);
      margin: 0 0 0 auto;
      border-radius: 0;
    }
    .sheet .layout {
      display: block;
    }
    .sheet .index {
      display: none;
    }
    .sheet .nav {
      position: static;
      max-height: 220px;
    }
    .sheet .close {
      display: block;
      margin-left: auto;
      margin-bottom: 18px;
    }
    :host([mode="inline"]) .layout,
    :host([mode="search"]) .layout {
      display: block;
    }
    :host([mode="search"]) .nav {
      position: static;
      max-height: 360px;
    }
    @container docs (max-width:1060px) {
      .layout {
        grid-template-columns: 228px minmax(0, 1fr);
      }
      .index {
        display: none;
      }
    }
    @container docs (max-width:710px) {
      .layout {
        display: block;
      }
      .nav {
        position: static;
        max-height: none;
        margin-bottom: 12px;
      }
      .articles-toggle {
        display: flex;
        justify-content: space-between;
        width: 100%;
        align-items: center;
        padding: 12px 1px;
        color: var(--kd-accent);
        font-weight: 600;
        font-size: 14px;
      }
      .articles-toggle:after {
        content: "+";
      }
      .articles-toggle[aria-expanded="true"]:after {
        content: "−";
      }
      .articles-toggle[aria-expanded="false"] ~ .links,
      .nav .caption {
        display: none;
      }
      .links {
        max-height: 232px;
        overflow: auto;
      }
      .nav .caption {
        margin-top: 16px;
      }
      .links button {
        padding: 8px 10px;
      }
      .index {
        display: none;
      }
      .lead {
        font-size: 15px;
      }
    }
  `

  class KruzerDocs extends HTMLElement {
    static observedAttributes = ['collection', 'article', 'mode']
    constructor() {
      super()
      this.attachShadow({ mode: 'open' })
    }
    connectedCallback() {
      this.load()
    }
    attributeChangedCallback() {
      if (this.isConnected) this.load()
    }
    disconnectedCallback() {
      this.pending?.abort()
      clearTimeout(this.timer)
      this.shadowRoot.replaceChildren()
      this.data = null
    }

    async get(path, init) {
      const response = await this.request(path, init)
      if (!response.ok)
        throw new Error(
          response.status === 404 || response.status === 403
            ? 'Este conteúdo não está disponível para o seu perfil.'
            : 'Não foi possível consultar a documentação.',
        )
      return response.json()
    }

    async load() {
      this.pending?.abort()
      clearTimeout(this.timer)
      this.data = null
      const controller = new AbortController()
      this.pending = controller
      const { signal } = controller
      this.shadowRoot.replaceChildren(el('style', styles))
      const main = el('div')
      const mode = this.getAttribute('mode') || 'portal'
      if (mode === 'drawer') {
        const dialog = el('dialog', null, { class: 'sheet', 'aria-label': 'Documentação' })
        dialog.append(
          button('Fechar', () => dialog.close(), { class: 'action close' }),
          main,
        )
        this.shadowRoot.append(
          button('Ajuda', () => dialog.showModal(), { class: 'action', part: 'trigger' }),
          dialog,
        )
      } else this.shadowRoot.append(main)
      main.append(el('p', 'Carregando guias…', { role: 'status', class: 'notice' }))
      const id = this.getAttribute('collection')
      if (!id || !slug.test(id)) return this.error(main, 'Coleção inválida.')
      this.path = '/api/v1/collections/' + id
      try {
        let data
        if (this.request) data = await this.get(this.path, { signal })
        else {
          const r = await fetch(new URL('collections/' + id + '.json', base), { signal, credentials: 'omit' })
          if (!r.ok) throw new Error('Coleção indisponível.')
          data = await r.json()
        }
        if (signal.aborted) return
        this.data = data
        const selected = this.getAttribute('article') || data.articles[0]?.slug
        const layout = el('div', null, { class: 'layout', part: 'layout' })
        main.replaceChildren(layout)
        if (mode !== 'inline') layout.append(this.navigation(selected, signal))
        if (mode === 'search') return
        if (!data.articles.some((p) => p.slug === selected)) return this.error(main, 'Artigo não encontrado.')
        const page = this.request
          ? await this.get(this.path + '/articles/' + selected, { signal })
          : data.articles.find((p) => p.slug === selected)
        if (signal.aborted) return
        const article = this.article(page, mode)
        layout.append(article)
        if (mode === 'portal') layout.append(this.index(article))
      } catch (err) {
        if (!signal.aborted) this.error(main, err.message)
      }
    }

    error(main, message) {
      main.replaceChildren(
        el('p', message, { role: 'alert', class: 'notice' }),
        button('Tentar novamente', () => this.load(), { class: 'action' }),
      )
    }

    navigate(key) {
      if (
        !this.dispatchEvent(
          new CustomEvent('docs-navigate', {
            detail: { slug: key },
            cancelable: true,
            bubbles: true,
            composed: true,
          }),
        )
      )
        return
      if (this.getAttribute('mode') === 'search') this.setAttribute('mode', 'portal')
      const reopen = this.shadowRoot.querySelector('.sheet')?.open
      this.setAttribute('article', key)
      if (reopen) this.shadowRoot.querySelector('.sheet')?.showModal()
      this.scrollIntoView({ block: 'start' })
    }

    navigation(selected, signal) {
      const nav = el('nav', null, { class: 'nav', part: 'navigation', 'aria-label': 'Artigos' })
      const search = el('label', null, { class: 'search' })
      search.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>'
      const field = el('input', null, {
        type: 'search',
        placeholder: 'Buscar na documentação',
        'aria-label': 'Buscar na documentação',
        part: 'search',
      })
      search.append(field)
      const links = el('div', null, { class: 'links', id: 'articles' })
      const toggle = button(
        'Todos os artigos',
        () => {
          toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'))
        },
        {
          class: 'articles-toggle',
          'aria-expanded': String(this.getAttribute('mode') === 'search'),
          'aria-controls': 'articles',
        },
      )
      const draw = (items) => {
        links.replaceChildren()
        items.forEach((p) => {
          const link = button(p.title, () => this.navigate(p.slug), { part: 'link' })
          if (p.slug === selected) link.setAttribute('aria-current', 'page')
          links.append(link)
        })
        if (!items.length)
          links.append(
            el('p', 'Nenhum artigo encontrado. Tente outro termo.', { class: 'notice', role: 'status' }),
          )
      }
      field.oninput = () => {
        clearTimeout(this.timer)
        toggle.setAttribute('aria-expanded', 'true')
        const q = field.value.trim()
        if (!q) return draw(this.data.articles)
        this.timer = setTimeout(async () => {
          try {
            const items = this.request
              ? (await this.get(this.path + '?q=' + encodeURIComponent(q), { signal })).articles
              : this.data.articles.filter((p) =>
                  normalize(p.title + ' ' + p.description + ' ' + p.markdown).includes(normalize(q)),
                )
            if (!signal.aborted && q === field.value.trim()) draw(items)
          } catch {
            if (!signal.aborted && q === field.value.trim())
              links.replaceChildren(el('p', 'Busca indisponível.', { role: 'alert' }))
          }
        }, 180)
      }
      draw(this.data.articles)
      nav.append(search, toggle, el('h2', this.data.name, { class: 'caption' }), links)
      if (this.data.canEdit) nav.append(button('+ Novo artigo', () => this.edit(), { class: 'action' }))
      return nav
    }

    article(page, mode) {
      const article = el('article', null, { part: 'article' })
      const by = el('div', this.data.name, { class: 'byline' })
      if (this.data.canEdit) by.append(button('Editar', () => this.edit(page), { class: 'action' }))
      article.append(by, el('h1', page.title, { part: 'title' }))
      if (page.description) article.append(el('p', page.description, { class: 'lead' }))
      const body = el('div', null, { class: 'body', part: 'body' })
      // O publicador gera HTML com HTML bruto e scripts desabilitados.
      body.innerHTML = page.html
      body.querySelectorAll('a[href^="#article/"]').forEach((link) => {
        link.onclick = (event) => {
          event.preventDefault()
          this.navigate(link.getAttribute('href').slice(9))
        }
      })
      article.append(body)
      if (mode === 'portal') {
        const i = this.data.articles.findIndex((a) => a.slug === page.slug)
        const pager = el('footer')
        const [prev, next] = [this.data.articles[i - 1], this.data.articles[i + 1]]
        pager.append(prev ? button('← ' + prev.title, () => this.navigate(prev.slug)) : el('span'))
        if (next) pager.append(button(next.title + ' →', () => this.navigate(next.slug)))
        article.append(pager)
      }
      return article
    }

    index(article) {
      const nav = el('nav', null, { class: 'index', part: 'outline', 'aria-label': 'Nesta página' })
      const headings = article.querySelectorAll('h2')
      if (headings.length) nav.append(el('h2', 'Nesta página', { class: 'caption' }))
      headings.forEach((h) => nav.append(button(h.textContent, () => h.scrollIntoView({ block: 'start' }))))
      return nav
    }

    edit(page) {
      const modal = el('dialog', null, { 'aria-label': 'Editar documentação' })
      const form = el('form')
      const add = (name, label, value, attrs) => {
        const wrap = el('label', label)
        const field = el(name === 'body' ? 'textarea' : 'input', null, { name, ...attrs })
        field.value = value || ''
        wrap.append(field)
        form.append(wrap)
      }
      form.append(el('h2', page ? 'Editar artigo' : 'Novo artigo'))
      add('title', 'Título', page?.title, { required: '', maxlength: 180 })
      add('slug', 'Identificador na URL', page?.slug, {
        required: '',
        pattern: '[a-z0-9]+(-[a-z0-9]+)*',
        ...(page ? { readonly: '' } : {}),
      })
      add('description', 'Resumo', page?.description, { maxlength: 600 })
      add('body', 'Conteúdo em Markdown', page?.source, { required: '', rows: 10 })
      const status = el('p', 'A alteração será enviada para revisão antes de ser publicada.', {
        class: 'notice',
        role: 'status',
      })
      const send = el('button', 'Enviar para revisão', { type: 'submit', class: 'action primary' })
      const actions = el('footer')
      actions.append(
        button('Fechar', () => modal.close(), { class: 'action' }),
        send,
      )
      form.append(status, actions)
      form.onsubmit = async (event) => {
        event.preventDefault()
        send.disabled = true
        try {
          const input = { ...Object.fromEntries(new FormData(form)), revision: page?.revision }
          const response = await this.request(this.path + '/proposals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          })
          const result = await response.json()
          if (!response.ok) throw new Error(result.message || 'Falha ao enviar.')
          status.replaceChildren(
            el('a', 'Proposta criada. Acompanhar revisão', {
              href: result.url,
              target: '_blank',
              rel: 'noopener noreferrer',
            }),
          )
          send.remove()
        } catch (error) {
          status.textContent = error.message
          send.disabled = false
        }
      }
      modal.onclose = () => modal.remove()
      modal.append(form)
      ;(this.shadowRoot.querySelector('.sheet') || this.shadowRoot).append(modal)
      modal.showModal()
    }
  }
  customElements.define('kruzer-docs', KruzerDocs)
})()

# Kruzer Docs

O Kruzer Docs publica coleções de Markdown e MDX para o site, o componente `<kruzer-docs>` e o MCP. O arquivo `collections.yml` define o tipo, a visibilidade, a permissão e a ordem dos artigos de cada coleção.

## Rodar localmente

Use Node.js 22 ou superior.

```sh
npm ci
npm run build
npm start
```

Abra [a central de ajuda](http://127.0.0.1:4400). Sem IAM configurado, o leitor mostra somente a coleção pública de suporte. Para habilitar as consultas privadas, passe as variáveis de ambiente ao processo da API.

| Variável | Uso |
| --- | --- |
| `HOST` e `PORT` | Por padrão, `127.0.0.1` e `4400`. |
| `IAM_PROFILE_URL` | Endereço do IAM que devolve o perfil e as permissões da sessão. O serviço o consulta a cada acesso autenticado. |
| `IAM_AGENT_TOKEN_URL` | Endereço do IAM que troca o token MCP por uma sessão curta. Sem ele, o MCP só atende conteúdo público. |
| `DOCS_ORIGINS` | Origens completas dos produtos autorizados, separadas por vírgulas, sem barra final. Para o OMS local, use `http://localhost:4373`. |
| `DOCS_MCP_COLLECTIONS` | Coleções que o servidor MCP pode consultar, separadas por vírgulas. O padrão é `suporte,oms`. As permissões do usuário continuam valendo. |
| `DOCS_REPOSITORY` | Repositório privado de destino no formato `organização/repositório`. |
| `DOCS_GITHUB_TOKEN` | Credencial de servidor com acesso ao conteúdo e aos pull requests desse repositório. Sem as duas variáveis do GitHub, a edição fica desligada. |

## Conteúdo e publicação

| Coleção | Tipo | Leitura |
| --- | --- | --- |
| `suporte` | Funcional | Pública |
| `oms` | Funcional | `oms:documentation:read` |
| `oms-tecnica` | Técnica | `oms:documentation-technical:read` |

O tipo orienta a busca. A visibilidade padrão é privada. Apenas `visibility: public` inclui a coleção na saída pública. Para editar, o perfil precisa de acesso ao artigo e da ação `edit` na mesma permissão. O catálogo do IAM está em `GET /api/core/v1/permissions`.

Para criar um artigo, use o botão **Novo artigo** no componente autenticado ou adicione `content/<coleção>/<identificador>.md`. O nome do arquivo usa letras minúsculas sem acento, números e hífens. Artigos antigos aparecem na ordem declarada em `articles`. Os novos entram em seguida.

```md
---
title: Como localizar um pedido
description: Consulte uma venda pelo código do canal.
---

Abra **Pedidos** e escolha o período em que a venda foi criada.

Consulte o [guia de pedidos](#article/pedidos).
```

Para ilustrar um artigo pelo Git, adicione a imagem em `content/<coleção>/images/` e use `![Legenda](/images/exemplo.png)`. O publicador incorpora PNG, JPEG e WebP de até 1 MB no HTML autorizado. Ele interpreta o Markdown e os componentes de texto já usados nos guias do OMS sem executar JSX.

Após revisão e merge, execute `npm run build` na cópia aprovada. Cada execução gera uma versão em `.dist/releases/` e troca `.dist/current` depois de validar as referências internas. O servidor usa a nova versão na próxima requisição. Para reverter, use a revisão anterior do Git e rode a publicação novamente.

**Publique na CDN somente o diretório `public/` indicado pelo comando.** A pasta acima dele guarda as fontes e os índices privados. Este repositório é público: não envie conteúdo restrito nem instruções de agentes para cá. Remover uma página da navegação não revoga o acesso às cópias já públicas.

## Transição do Mintlify

1. **Primeiro deploy.** O Mintlify continua publicando todas as abas, inclusive a do OMS, a cada push na `main`. O `.mintignore` só tira do site o código do serviço e `content/`. O painel passa a mostrar os mesmos guias pelo componente, com login. Enquanto esta fase durar, os guias em `oms/` são públicos no site, mesmo com `visibility: private` em `collections.yml`.
2. **Virada para o componente.** Com o componente validado em produção, retire a aba OMS de `docs.json`, inclua `oms/` no `.mintignore` e revise os links do site que apontam para `/oms/`. Depois valide as URLs antigas sem login.

## Rodar em contêiner

```sh
docker build -t kruzer-docs .
docker run --rm -p 4400:4400 kruzer-docs
```

A imagem já sai com o conteúdo publicado do commit em que foi gerada. Para atualizar os guias, gere uma imagem nova. Para voltar, use a imagem anterior. `GET /health` responde 200 quando há uma versão publicada pronta para leitura. Cada instância consulta um único IAM, então cada ambiente precisa da sua, com `IAM_PROFILE_URL`, `IAM_AGENT_TOKEN_URL` e `DOCS_ORIGINS` próprios.

## Usar no site e nos produtos

```html
<script defer src="https://docs.example.com/embed.js"></script>
<kruzer-docs collection="suporte"></kruzer-docs>
```

O componente usa Shadow DOM e aceita os modos `portal`, `inline`, `drawer` e `search`. Defina `article` para abrir um guia específico. Personalize as variáveis `--docs-primary`, `--docs-text`, `--docs-background`, `--docs-muted`, `--docs-border`, `--docs-subtle`, `--docs-font-family` e `--docs-border-radius`. Os elementos `search`, `navigation`, `article`, `title` e `outline` podem ser estilizados via `::part()`.

Para conteúdo privado, defina a função `request(path, init)` no elemento antes de inseri-lo. O produto deve retornar uma `Response` autenticada, limitada à origem e à coleção configuradas. A navegação emite `docs-navigate` com `detail.slug`. O produto pode cancelar o evento e atualizar sua própria URL.

No OMS e no IAM, configure `apiUrls.docs` em `__APP_CONFIG__` e `__IAM_CONFIG__` com a origem do serviço, por exemplo `http://127.0.0.1:4400` no ambiente local. Inclua em `DOCS_ORIGINS` as origens dos painéis que fazem as requisições.

A aba OMS da matriz de funções do IAM lê `/api/core/v1/permissions?module=oms`. Conceda **Guias do OMS → Consultar artigos** aos perfis que devem ver **Ajuda → Documentação**. A rota `/oms/help/:article?` usa a sessão do painel. Os chamados seguem as permissões do suporte.

## API e assistentes

- `GET /api/v1/collections` lista as coleções disponíveis na sessão.
- `GET /api/v1/collections/oms?q=pedido` pesquisa nos títulos, descrições e textos.
- `GET /api/v1/collections/oms/articles/pedidos` devolve HTML, Markdown e versão.
- `POST /api/v1/collections/oms/proposals` propõe uma alteração com `slug`, `title`, `description` e `body`. Para atualizar, use `source` como texto de partida e envie também `revision`. O serviço verifica o repositório privado e a revisão antes de abrir uma branch e um PR.

Conecte o cliente MCP via Streamable HTTP em `/mcp`. Para acesso privado, use o token MCP do IAM no cabeçalho `Authorization: Bearer`. O servidor troca a credencial por uma sessão curta no IAM antes de consultar o perfil. O agente tem acesso à interseção das coleções habilitadas e das permissões da pessoa.

Use `docs_collections`, `docs_search` e `docs_read` para obter fontes e versões. A ferramenta `docs_propose` só aparece se a edição estiver habilitada e houver uma coleção editável. Para atualizar, envie o conteúdo de `editSource` com a alteração e a revisão lida. O agente pode propor mudanças. A publicação depende da revisão do PR.

## Testes

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Para reutilizar um Chromium instalado, informe o executável em `CHROMIUM_PATH`. Os testes usam serviços locais e simulam o IAM e o GitHub.

# Documentação do Repositório `kruzer/docs`

## Visão Geral

O [Kruzer Docs](../README.md) entrega conteúdo pelo site, pelo componente incorporado, pela API e pelo MCP. Consulte [collections.yml](../collections.yml) para saber a visibilidade, a permissão e o público de cada coleção. No componente e na API, os guias do OMS e as referências técnicas exigem permissão, mas o código-fonte deste repositório é público. A publicação na CDN usa somente a saída `public/` do build.

Os demais arquivos desta pasta descrevem o site Mintlify, que continua no ar com todas as abas até a virada para o componente:

- **Plataforma** (`plataforma-kruzer/`) — conceitos transversais: IAM (autenticação, permissões, SSO) e o MCP público da própria documentação.
- **DevTools** (`devtools/`) — iPaaS (Triggers/Consumers), API Gateway, CLI `krz`, IDK `@kruzer/idk`.
- **OMS** (`oms/`) — gestão de pedidos, tokens MCP e referência de API auto-gerada.
- **PIM** (`pim/`) — gestão de informações de produto, com referência de API auto-gerada a partir do `pim-api`.

## Documentação Disponível

### Arquitetura e Stack
- [Stack Tecnológica](stack.md) — Mintlify, MDX, `docs.json`, ferramentas
- [Padrões de Design](patterns.md) — estrutura de pastas, frontmatter, componentes Mintlify, convenções

### Funcionalidades e Regras
- [Funcionalidades](features.md) — mapa página-a-página do conteúdo (atualizado para multi-módulo)
- [Regras de Negócio](business-rules.md) — regras editoriais, sincronização com `docs.json`, idioma, estilo
- [Gotchas](gotchas.md) — armadilhas Mintlify/MDX, dependências de ordem, configurações não-óbvias

### Integrações
- [Integrações](integrations.md) — relação com Mintlify, GitHub e os repos da Kruzer (`@kruzer/cli`, `@kruzer/idk`, `pim-api`, `iam-api`, etc.) incluindo o fluxo de geração de OpenAPI

## Links Rápidos

- Repositório: `kruzer-corp/docs` (branch principal: `main`)
- Deploy do site: automático via Mintlify GitHub App ao push em `main`
- Preview local: `mint dev` (requer `npm i -g mint`) — http://localhost:3000
- Logo aponta para: `https://docs.kruzer.ai/`

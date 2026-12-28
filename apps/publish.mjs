import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile, digest, view } from '../packages/catalog.mjs'

export const root = fileURLToPath(new URL('../', import.meta.url))

export function publish(dir = root, output = dir) {
  const collections = compile(dir)
  const dist = join(output, '.dist')
  const release = digest(
    JSON.stringify(collections) +
      readFileSync(join(dir, 'packages/embed.js')) +
      readFileSync(join(dir, 'apps/index.html')) +
      readFileSync(join(dir, 'logo/light.svg')),
  ).slice(0, 16)
  const folder = join(dist, 'releases', release)
  const site = join(folder, 'public')
  if (!existsSync(folder)) {
    const staging = join(dist, 'releases', release + '-' + process.pid)
    const assets = join(staging, 'public')
    mkdirSync(join(assets, 'collections'), { recursive: true })
    copyFileSync(join(dir, 'packages/embed.js'), join(assets, 'embed.js'))
    copyFileSync(join(dir, 'logo/light.svg'), join(assets, 'logo.svg'))
    copyFileSync(join(dir, 'apps/index.html'), join(assets, 'index.html'))
    for (const { id, name, kind, visibility, pages, version } of collections) {
      if (visibility !== 'public') continue
      writeFileSync(
        join(assets, 'collections', id + '.json'),
        JSON.stringify({ id, name, kind, version, articles: pages.map(view) }),
      )
    }
    writeFileSync(join(staging, 'catalog.json'), JSON.stringify(collections))
    renameSync(staging, folder)
  }
  const tmp = join(dist, 'current-' + process.pid)
  writeFileSync(tmp, release)
  renameSync(tmp, join(dist, 'current'))
  return { release, site }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('Diretório público', publish().site)
}

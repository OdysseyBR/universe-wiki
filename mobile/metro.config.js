// ─── Metro: compartilha os módulos PUROS de ../shared ────────────────────────
// O app importa os mesmos módulos usados pelo site e pela API (busca, menções,
// markdown do assistente, relatos, categorias...). Eles ficam fora da pasta
// mobile/, então o Metro precisa observar ../shared.
const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const sharedRoot = path.resolve(projectRoot, '..', 'shared')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [...(config.watchFolders || []), sharedRoot]
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')]

// Não deixa o Metro perder tempo observando caches dentro de node_modules
// (mantém qualquer blockList que o Expo já tenha configurado).
const extraBlock = [/[/\\]\.git[/\\].*/, /[/\\]node_modules[/\\].*[/\\]\.cache[/\\].*/]
const currentBlock = config.resolver.blockList
config.resolver.blockList = Array.isArray(currentBlock)
  ? [...currentBlock, ...extraBlock]
  : currentBlock
    ? [currentBlock, ...extraBlock]
    : extraBlock

module.exports = config

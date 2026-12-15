// Reexportado da fonte única (shared/wikilink.js), que também é usada pelo
// pré-renderizador do servidor — a página do artigo e o HTML que os crawlers
// leem resolvem [[menções]] exatamente igual.

export {
  parseWikiLinks, slugifyCode, generateCode, uniqueCode, isValidCode,
  buildArticleIndex, resolveWikiTarget, extractWikiLinks,
} from '../../shared/wikilink'

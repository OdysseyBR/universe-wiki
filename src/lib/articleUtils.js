// Reexportado da fonte única (shared/articleutils.js), usada pelo site e pelo
// app mobile. Assim o app nativo e o navegador calculam backlinks, relacionados,
// relações e família exatamente do mesmo jeito.

export {
  stripHtml, sortByTitle, getRelatedArticles, computeBacklinksMap, getBacklinks, computeBrokenLinks, computeOrphans, resolveCodes, resolveFamily, resolveRelations, RELATION_TYPES,
} from '../../shared/articleutils.js'

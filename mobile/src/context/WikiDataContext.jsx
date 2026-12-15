// ─── Dados da wiki compartilhados entre as telas ─────────────────────────────
// Carrega uma vez os artigos publicados, categorias, universos e mapas (com
// cache local) e oferece busca em memória, rótulos e atualização por
// "puxar para baixo" (pull-to-refresh).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { buildArticleIndex } from '../../../shared/wikilink.js'
import { DEFAULT_CATEGORIES } from '../../../shared/categories.js'
import { DEFAULT_UNIVERSES } from '../../../shared/universes.js'
import {
  fetchPublishedArticles, fetchCategories, fetchUniverses, fetchMaps,
} from '../lib/wiki.js'

const WikiDataContext = createContext(null)

const INITIAL = {
  articles: [],
  categories: DEFAULT_CATEGORIES,
  universes: DEFAULT_UNIVERSES,
  maps: [],
  loading: true,
  refreshing: false,
  stale: false,
  error: '',
  updatedAt: 0,
}

export function WikiDataProvider({ children }) {
  const [state, setState] = useState(INITIAL)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const load = useCallback(async ({ force = false } = {}) => {
    if (force) setState(prev => ({ ...prev, refreshing: true }))
    try {
      const [arts, cats, unis, maps] = await Promise.all([
        fetchPublishedArticles({ force }),
        fetchCategories({ force }),
        fetchUniverses({ force }),
        fetchMaps({ force }).catch(() => ({ data: [], stale: false, at: Date.now() })),
      ])
      if (!mounted.current) return
      const stale = Boolean(arts.stale || cats.stale || unis.stale)
      setState({
        articles: Array.isArray(arts.data) ? arts.data : [],
        categories: Array.isArray(cats.data) && cats.data.length ? cats.data : DEFAULT_CATEGORIES,
        universes: Array.isArray(unis.data) && unis.data.length ? unis.data : DEFAULT_UNIVERSES,
        maps: Array.isArray(maps.data) ? maps.data : [],
        loading: false,
        refreshing: false,
        stale,
        error: '',
        updatedAt: Date.now(),
      })
    } catch {
      if (!mounted.current) return
      setState(prev => ({
        ...prev,
        loading: false,
        refreshing: false,
        stale: prev.articles.length > 0,
        error: prev.articles.length > 0
          ? ''
          : 'Não foi possível carregar a wiki. Verifique sua conexão e tente novamente.',
      }))
    }
  }, [])

  useEffect(() => { load() }, [load])

  const refresh = useCallback(() => load({ force: true }), [load])

  const value = useMemo(() => {
    const byId = new Map(state.articles.map(a => [a.id, a]))
    const categoryById = new Map(state.categories.map(c => [c.id, c]))
    const universeById = new Map(state.universes.map(u => [u.id, u]))
    return {
      ...state,
      byId,
      index: buildArticleIndex(state.articles),
      categoryById,
      universeById,
      refresh,
      getArticleById: (id) => byId.get(id) || null,
      categoryLabel: (id) => categoryById.get(id)?.label || id || 'Sem categoria',
      universeLabel: (id) => universeById.get(id)?.label || null,
      articlesInCategory: (catId) => state.articles
        .filter(a => a.category === catId)
        .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR')),
    }
  }, [state, refresh])

  return <WikiDataContext.Provider value={value}>{children}</WikiDataContext.Provider>
}

export function useWikiData() {
  const ctx = useContext(WikiDataContext)
  if (!ctx) throw new Error('useWikiData precisa estar dentro de <WikiDataProvider>.')
  return ctx
}

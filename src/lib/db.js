import {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, getDocs, query, where, orderBy, serverTimestamp, limit, onSnapshot
} from 'firebase/firestore'
import { db } from './firebase'
import { DEFAULT_CATEGORIES, slugifyCategory } from '../../shared/categories'
import { isPublished } from '../../shared/articles'
import { searchWikiArticles } from '../../shared/search'

// Reexportados da fonte única (shared/categories.js), que também é usada
// pelas funções do Vercel em /api para gerar sitemap, llms.txt e o HTML
// pré-renderizado que os crawlers (Google e IAs) leem.
export { DEFAULT_CATEGORIES, slugifyCategory }

// ─── Categorias fixas (fallback) ─────────────────────────────────────────────
// O campo `icon` guarda uma CHAVE de ícone (mapeada em lib/categoryIcons.js
// para um componente lucide), não mais um emoji.

// Mantidos para compatibilidade com código existente
export const CATEGORIES        = DEFAULT_CATEGORIES.map(c => c.id)
export const CATEGORY_LABELS   = Object.fromEntries(DEFAULT_CATEGORIES.map(c => [c.id, c.label]))
export const CATEGORY_ICONS    = Object.fromEntries(DEFAULT_CATEGORIES.map(c => [c.id, c.icon]))

// ─── Categorias customizadas ──────────────────────────────────────────────────

export async function createCategory(data) {
  // Usa o slug como id do documento (o resto do código monta refs com o slug).
  // addDoc geraria um id aleatório e editar/deletar apontaria pro doc errado.
  if (DEFAULT_CATEGORIES.some(c => c.id === data.id)) {
    throw new Error('Já existe uma categoria padrão com este nome.')
  }
  const ref = doc(db, 'categories', data.id)
  const snap = await getDoc(ref)
  if (snap.exists()) throw new Error('Já existe uma categoria com este id.')
  await setDoc(ref, { ...data, createdAt: serverTimestamp() })
  return ref
}

export async function getCustomCategories() {
  const snap = await getDocs(query(collection(db, 'categories'), orderBy('createdAt')))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function getAllCategories() {
  const custom = await getCustomCategories()
  return [...DEFAULT_CATEGORIES, ...custom]
}

export function subscribeToCategorias(callback) {
  return onSnapshot(
    query(collection(db, 'categories'), orderBy('createdAt')),
    snap => {
      const saved = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      // Sobrepõe categorias padrão com versões editadas salvas no Firestore
      const savedIds = new Set(saved.map(c => c.id))
      const defaults = DEFAULT_CATEGORIES
        .filter(c => !savedIds.has(c.id))
        .map(c => ({ ...c, custom: false }))
      const customOnly = saved.filter(c => !DEFAULT_CATEGORIES.find(d => d.id === c.id))
      const overrides  = saved.filter(c => DEFAULT_CATEGORIES.find(d => d.id === c.id))
      const mergedDefaults = DEFAULT_CATEGORIES.map(d => {
        const override = overrides.find(o => o.id === d.id)
        return override ? { ...d, ...override } : { ...d, custom: false }
      })
      callback([...mergedDefaults, ...customOnly.map(c => ({ ...c, custom: true }))])
    }
  )
}

// ─── Artigos ──────────────────────────────────────────────────────────────────

export async function createArticle(data) {
  return addDoc(collection(db, 'articles'), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateArticle(id, data) {
  return updateDoc(doc(db, 'articles', id), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteArticle(id) {
  return deleteDoc(doc(db, 'articles', id))
}

export async function getArticle(id) {
  const snap = await getDoc(doc(db, 'articles', id))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function getArticlesByCategory(category) {
  const q = query(
    collection(db, 'articles'),
    where('category', '==', category),
    orderBy('title')
  )
  const snap = await getDocs(q)
  // Rascunhos não aparecem nas listas públicas (o admin os vê em Rascunhos).
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(isPublished)
}

export async function getAllArticles() {
  const q = query(collection(db, 'articles'), orderBy('updatedAt', 'desc'))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

// Só os artigos publicados — rascunhos ficam visíveis apenas para o admin
// (editor, histórico e a página de rascunhos).
export async function getPublishedArticles() {
  return (await getAllArticles()).filter(isPublished)
}

export async function getRecentArticles(n = 8, { includeDrafts = false } = {}) {
  // Busca todos para filtrar rascunhos ANTES de cortar em `n` — senão vários
  // rascunhos recentes diminuiriam a lista de publicados.
  const all = await getAllArticles()
  const list = includeDrafts ? all : all.filter(isPublished)
  return list.slice(0, n)
}

// Busca completa (ranking, acentos, prefixo, erro de digitação, filtros, #tag).
// Devolve { results: [{ article, score, snippet, … }], total, relaxed, suggestion, parsed }.
export async function searchWiki(term, options = {}) {
  const all = await getAllArticles()
  return searchWikiArticles(all, term, options)
}

// Compatibilidade: lista simples de artigos ordenados por relevância.
export async function searchArticles(term, options = {}) {
  const res = await searchWiki(term, options)
  return res.results.map(r => r.article)
}

// ─── Histórico de versões (subcoleção articles/{id}/revisions) ───────────────

export async function createRevision(articleId, snapshot, savedBy = '') {
  return addDoc(collection(db, 'articles', articleId, 'revisions'), {
    ...snapshot,
    savedAt: serverTimestamp(),
    savedBy,
  })
}

export async function getRevisions(articleId) {
  const q = query(
    collection(db, 'articles', articleId, 'revisions'),
    orderBy('savedAt', 'desc')
  )
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function getRevision(articleId, revisionId) {
  const snap = await getDoc(doc(db, 'articles', articleId, 'revisions', revisionId))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function getArticleByTitle(title) {
  const all = await getAllArticles()
  return all.find(a => a.title?.toLowerCase() === title.toLowerCase()) || null
}

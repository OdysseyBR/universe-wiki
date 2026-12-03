import {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, getDocs, query, where, orderBy, serverTimestamp, limit, onSnapshot
} from 'firebase/firestore'
import { db } from './firebase'

// ─── Categorias fixas (fallback) ─────────────────────────────────────────────
// O campo `icon` guarda uma CHAVE de ícone (mapeada em lib/categoryIcons.js
// para um componente lucide), não mais um emoji.

export const DEFAULT_CATEGORIES = [
  { id: 'universo',   label: 'Universo',                          icon: 'orbit' },
  { id: 'geografia',  label: 'Geografia',                         icon: 'globe' },
  { id: 'reinos-e-nacoes', label: 'Reinos e Nações',              icon: 'flag' },
  { id: 'cidades-e-vilas', label: 'Cidades e Vilas',              icon: 'building-2' },
  { id: 'locais',     label: 'Locais',                            icon: 'map-pin' },
  { id: 'personagens', label: 'Personagens',                      icon: 'users' },
  { id: 'familias-e-dinastias', label: 'Famílias e Dinastias',    icon: 'crown' },
  { id: 'povos-e-racas', label: 'Povos e Raças',                  icon: 'users-round' },
  { id: 'criaturas',  label: 'Criaturas',                         icon: 'paw-print' },
  { id: 'historia',   label: 'História',                          icon: 'scroll' },
  { id: 'cronologia', label: 'Cronologia',                        icon: 'hourglass' },
  { id: 'guerras-e-conflitos', label: 'Guerras e Conflitos',      icon: 'swords' },
  { id: 'politica-e-governo', label: 'Política e Governo',        icon: 'landmark' },
  { id: 'organizacoes', label: 'Organizações',                    icon: 'briefcase' },
  { id: 'religiao',   label: 'Religião',                          icon: 'church' },
  { id: 'magia',      label: 'Magia',                             icon: 'wand' },
  { id: 'runas',      label: 'Runas',                             icon: 'hash' },
  { id: 'idiomas',    label: 'Idiomas',                           icon: 'languages' },
  { id: 'cultura-e-sociedade', label: 'Cultura e Sociedade',      icon: 'palette' },
  { id: 'economia-e-comercio', label: 'Economia e Comércio',      icon: 'banknote' },
  { id: 'militar',    label: 'Militar',                           icon: 'shield' },
  { id: 'armas-e-equipamentos', label: 'Armas e Equipamentos',    icon: 'sword' },
  { id: 'objetos-e-artefatos', label: 'Objetos e Artefatos',      icon: 'gem' },
  { id: 'arquitetura-e-construcoes', label: 'Arquitetura e Construções', icon: 'pencil-ruler' },
  { id: 'flora-e-fauna', label: 'Flora e Fauna',                  icon: 'leaf' },
  { id: 'recursos-naturais', label: 'Recursos Naturais',          icon: 'mountain' },
  { id: 'educacao-e-conhecimento', label: 'Educação e Conhecimento', icon: 'graduation-cap' },
  { id: 'personagens-historicos', label: 'Personagens Históricos', icon: 'feather' },
  { id: 'eventos',    label: 'Eventos',                           icon: 'calendar' },
  { id: 'transportes-e-viagens', label: 'Transportes e Viagens',  icon: 'compass' },
  { id: 'leis-e-justica', label: 'Leis e Justiça',                icon: 'gavel' },
  { id: 'diplomacia-e-relacoes-internacionais', label: 'Diplomacia e Relações Internacionais', icon: 'handshake' },
  { id: 'profissoes-e-ocupacoes', label: 'Profissões e Ocupações', icon: 'hard-hat' },
  { id: 'alimentacao-e-culinaria', label: 'Alimentação e Culinária', icon: 'utensils' },
  { id: 'vestuario-e-moda', label: 'Vestuário e Moda',            icon: 'shirt' },
  { id: 'geologia-e-clima', label: 'Geologia e Clima',            icon: 'cloud' },
  { id: 'misterios-e-lendas', label: 'Mistérios e Lendas',        icon: 'eye' },
  { id: 'livros-e-obras', label: 'Livros e Obras',                icon: 'book-open' },
  { id: 'conceitos-e-terminologia', label: 'Conceitos e Terminologia', icon: 'lightbulb' },
  { id: 'tecnologia-e-invencoes', label: 'Tecnologia e Invenções', icon: 'cpu' },
]

// Mantidos para compatibilidade com código existente
export const CATEGORIES        = DEFAULT_CATEGORIES.map(c => c.id)
export const CATEGORY_LABELS   = Object.fromEntries(DEFAULT_CATEGORIES.map(c => [c.id, c.label]))
export const CATEGORY_ICONS    = Object.fromEntries(DEFAULT_CATEGORIES.map(c => [c.id, c.icon]))

// Slug de categoria em minúsculas, sem acentos e com hífens
// ("Alimentação e Culinária" → "alimentacao-e-culinaria").
export function slugifyCategory(label) {
  return label
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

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
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function getAllArticles() {
  const q = query(collection(db, 'articles'), orderBy('updatedAt', 'desc'))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function getRecentArticles(n = 8) {
  const q = query(collection(db, 'articles'), orderBy('updatedAt', 'desc'), limit(n))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function searchArticles(term) {
  const all = await getAllArticles()
  const t = term.toLowerCase()
  return all.filter(a =>
    a.title?.toLowerCase().includes(t) ||
    a.summary?.toLowerCase().includes(t) ||
    (a.tags || []).some(tag => tag.toLowerCase().includes(t))
  )
}

export async function getArticleByTitle(title) {
  const all = await getAllArticles()
  return all.find(a => a.title?.toLowerCase() === title.toLowerCase()) || null
}

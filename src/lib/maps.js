// ─── Mapas (coleção `maps`) ─────────────────────────────────────────────────
// Um mapa tem uma imagem e uma lista de marcadores posicionados em
// percentuais (x, y de 0 a 100), cada um apontando para um artigo.

import {
  collection, doc, addDoc, getDoc, getDocs, updateDoc, deleteDoc,
  orderBy, query, serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase'

export async function getMaps() {
  const q = query(collection(db, 'maps'), orderBy('createdAt', 'desc'))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function getMap(id) {
  const snap = await getDoc(doc(db, 'maps', id))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function createMap(data) {
  return addDoc(collection(db, 'maps'), {
    title: data.title || '',
    description: data.description || '',
    universe: data.universe || 'geral',
    image: data.image || '',
    markers: data.markers || [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateMap(id, data) {
  return updateDoc(doc(db, 'maps', id), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteMap(id) {
  return deleteDoc(doc(db, 'maps', id))
}

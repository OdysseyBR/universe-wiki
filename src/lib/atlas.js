// ─── Atlas (coleção `places`) ───────────────────────────────────────────────
// Cada pino é um documento com nome, tipo e coordenadas geográficas.
// O vínculo com um artigo é OPCIONAL: guardamos código, id e título para a
// página pública não precisar carregar todos os artigos só para montar o link.

import {
  collection, doc, addDoc, updateDoc, deleteDoc, getDocs,
  onSnapshot, orderBy, query, serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase'
import { validatePlace } from '../../shared/geo'

export const PLACES_COLLECTION = 'places'

function toPlace(d) {
  return { id: d.id, ...d.data() }
}

export function subscribePlaces(callback, onError) {
  return onSnapshot(
    query(collection(db, PLACES_COLLECTION), orderBy('name')),
    snap => callback(snap.docs.map(toPlace)),
    onError
  )
}

export async function getPlaces() {
  const snap = await getDocs(query(collection(db, PLACES_COLLECTION), orderBy('name')))
  return snap.docs.map(toPlace)
}

function checked(data) {
  const { ok, errors, value } = validatePlace(data)
  if (!ok) {
    const err = new Error(Object.values(errors)[0] || 'Pino inválido.')
    err.errors = errors
    throw err
  }
  return value
}

export async function createPlace(data) {
  return addDoc(collection(db, PLACES_COLLECTION), {
    ...checked(data),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updatePlace(id, data) {
  return updateDoc(doc(db, PLACES_COLLECTION, id), {
    ...checked(data),
    updatedAt: serverTimestamp(),
  })
}

export async function deletePlace(id) {
  return deleteDoc(doc(db, PLACES_COLLECTION, id))
}

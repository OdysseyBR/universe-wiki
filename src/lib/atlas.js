// ─── Atlas (coleções `places` e `labels`) ───────────────────────────────────
// Cada pino é um documento com nome, tipo e coordenadas geográficas. Cada
// texto do mapa (label) é um documento independente com texto, tamanho, cor e
// coordenadas. O vínculo de um pino com um artigo é OPCIONAL: guardamos
// código, id e título para a página pública não precisar carregar todos os
// artigos só para montar o link.

import {
  collection, doc, addDoc, updateDoc, deleteDoc, getDocs,
  onSnapshot, orderBy, query, serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase'
import { validatePlace, validateLabel } from '../../shared/geo'

export const PLACES_COLLECTION = 'places'
export const LABELS_COLLECTION = 'labels'

function toPlace(d) {
  return { id: d.id, ...d.data() }
}

function toLabel(d) {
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

function checked(data, validate, fallbackMessage) {
  const { ok, errors, value } = validate(data)
  if (!ok) {
    const err = new Error(Object.values(errors)[0] || fallbackMessage)
    err.errors = errors
    throw err
  }
  return value
}

export async function createPlace(data) {
  return addDoc(collection(db, PLACES_COLLECTION), {
    ...checked(data, validatePlace, 'Pino inválido.'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updatePlace(id, data) {
  return updateDoc(doc(db, PLACES_COLLECTION, id), {
    ...checked(data, validatePlace, 'Pino inválido.'),
    updatedAt: serverTimestamp(),
  })
}

export async function deletePlace(id) {
  return deleteDoc(doc(db, PLACES_COLLECTION, id))
}

// ── Textos do mapa (labels) ────────────────────────────────────────────────

export function subscribeLabels(callback, onError) {
  return onSnapshot(
    query(collection(db, LABELS_COLLECTION), orderBy('text')),
    snap => callback(snap.docs.map(toLabel)),
    onError
  )
}

export async function getLabels() {
  const snap = await getDocs(query(collection(db, LABELS_COLLECTION), orderBy('text')))
  return snap.docs.map(toLabel)
}

export async function createLabel(data) {
  return addDoc(collection(db, LABELS_COLLECTION), {
    ...checked(data, validateLabel, 'Texto inválido.'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateLabel(id, data) {
  return updateDoc(doc(db, LABELS_COLLECTION, id), {
    ...checked(data, validateLabel, 'Texto inválido.'),
    updatedAt: serverTimestamp(),
  })
}

export async function deleteLabel(id) {
  return deleteDoc(doc(db, LABELS_COLLECTION, id))
}

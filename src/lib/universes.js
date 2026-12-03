import { useEffect, useState } from 'react'
import {
  collection, doc, getDoc, setDoc, deleteDoc,
  onSnapshot, serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase'
import {
  DEFAULT_UNIVERSES, slugifyUniverse, mergeUniverses, getUniverseLabel,
} from '../../shared/universes'

// Reexportados da fonte única (shared/universes.js), que também é usada
// pelas funções do Vercel em /api para pré-renderizar o rótulo do universo.
export { DEFAULT_UNIVERSES, slugifyUniverse, getUniverseLabel }

// ─── Assinatura em tempo real ────────────────────────────────────────────────
// Universos padrão vêm do código e qualquer documento salvo no Firestore
// sobrescreve (override) ou vira um universo customizado.

export function subscribeToUniverses(callback) {
  return onSnapshot(collection(db, 'universes'), snap => {
    const saved = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    callback(mergeUniverses(saved))
  })
}

export function useUniverses() {
  const [universes, setUniverses] = useState(DEFAULT_UNIVERSES)
  useEffect(() => subscribeToUniverses(setUniverses), [])
  return universes
}

// ─── CRUD ────────────────────────────────────────────────────────────────────

export async function createUniverse({ id, label }) {
  // Colide com um padrão do código? O documento pode nem existir no
  // Firestore (defaults são só código), então o getDoc sozinho não basta.
  if (DEFAULT_UNIVERSES.some(d => d.id === id)) {
    throw new Error('Já existe um universo padrão com este nome.')
  }
  const ref = doc(db, 'universes', id)
  const snap = await getDoc(ref)
  if (snap.exists()) throw new Error('Já existe um universo com este id.')
  await setDoc(ref, { label, createdAt: serverTimestamp() })
}

export async function updateUniverse(id, data) {
  // setDoc com merge cria o documento se não existir — é assim que um
  // universo padrão ganha uma edição (override) salva no Firestore.
  await setDoc(doc(db, 'universes', id), { ...data, updatedAt: serverTimestamp() }, { merge: true })
}

export async function deleteUniverse(id) {
  await deleteDoc(doc(db, 'universes', id))
}

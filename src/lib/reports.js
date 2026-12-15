// ─── Relatos de erros/sugestões (cliente) ───────────────────────────────────
// Criação pública (leitor) e leitura/moderação apenas pelo admin.
// A validação final é feita pelas regras do Firestore (firestore.rules).

import {
  collection, addDoc, getDocs, query, orderBy, doc, updateDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase'
import { validateReportInput } from '../../shared/reports'

export async function createReport(article, input) {
  const result = validateReportInput({
    ...input,
    articleId: article?.id,
    articleTitle: article?.title || '',
    articleCode: article?.code || '',
  })
  if (!result.ok) {
    const err = new Error(Object.values(result.errors)[0] || 'Relato inválido.')
    err.fields = result.errors
    throw err
  }
  return addDoc(collection(db, 'reports'), {
    ...result.value,
    status: 'open',
    createdAt: serverTimestamp(),
  })
}

export async function getReports() {
  const snap = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc')))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

export async function setReportStatus(id, status, byEmail = '') {
  return updateDoc(doc(db, 'reports', id), {
    status,
    resolvedAt: status === 'open' ? null : serverTimestamp(),
    resolvedBy: status === 'open' ? '' : byEmail,
  })
}

export async function setReportNote(id, adminNote) {
  return updateDoc(doc(db, 'reports', id), { adminNote: String(adminNote ?? '') })
}

export async function deleteReport(id) {
  return deleteDoc(doc(db, 'reports', id))
}

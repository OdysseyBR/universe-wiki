// ─── Cache local (AsyncStorage) ──────────────────────────────────────────────
// Guarda as respostas do Firestore no aparelho com data de validade. Se a
// rede falhar, devolve o último dado salvo (modo offline) marcado como stale.

import AsyncStorage from '@react-native-async-storage/async-storage'

const PREFIX = 'vaha_cache_v1:'

export async function readCache(key) {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || !('data' in parsed) || typeof parsed.at !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

export async function writeCache(key, data) {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // sem espaço/armazenamento indisponível: seguir sem cache
  }
}

export async function removeCache(key) {
  try { await AsyncStorage.removeItem(PREFIX + key) } catch { /* ignorar */ }
}

// Carrega com cache:
//   - cache fresco e !force → devolve sem tocar na rede;
//   - senão busca no `fetcher` e atualiza o cache;
//   - se o `fetcher` falhar e existir cache → devolve o cache como stale.
// Retorno: { data, stale, fromCache, at }
export async function cachedLoad(key, ttlMs, fetcher, { force = false } = {}) {
  const hit = await readCache(key)
  const fresh = hit && Date.now() - hit.at < ttlMs
  if (fresh && !force) {
    return { data: hit.data, stale: false, fromCache: true, at: hit.at }
  }
  try {
    const data = await fetcher()
    const at = Date.now()
    await writeCache(key, data)
    return { data, stale: false, fromCache: false, at }
  } catch (err) {
    if (hit) {
      return { data: hit.data, stale: true, fromCache: true, at: hit.at, error: err }
    }
    throw err
  }
}

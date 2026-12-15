import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { subscribeToCategorias, createCategory, slugifyCategory } from '../lib/db'
import { db } from '../lib/firebase'
import { doc, getDoc, deleteDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { CategoryIcon, ICON_OPTIONS } from '../lib/categoryIcons'
import { Pencil, Trash2, Plus, Save, X, ChevronRight, Loader } from 'lucide-react'
import Seo from '../components/Seo'

function EditRow({ cat, onSave, onCancel }) {
  const [label, setLabel] = useState(cat.label)
  const [icon, setIcon]   = useState(cat.icon)
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!label.trim()) return
    setSaving(true)
    try {
      await onSave(cat.id, { label: label.trim(), icon })
      onCancel()
    } catch {
      alert('Erro ao salvar categoria.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="border border-wiki-teal/30 bg-wiki-teal/5 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <input type="text" value={label} onChange={e => setLabel(e.target.value)}
          className="flex-1 border border-wiki-border px-3 py-1.5 text-sm text-wiki-charcoal focus:outline-none focus:border-wiki-navy bg-wiki-surface" />
        <button onClick={handleSave} disabled={saving} className="btn-primary text-xs py-1.5">
          {saving ? <Loader size={12} className="animate-spin" /> : <Save size={12} />} Salvar
        </button>
        <button onClick={onCancel} className="btn-wiki text-xs py-1.5"><X size={12} /></button>
      </div>
      <div>
        <p className="text-xs text-wiki-text-muted mb-1">Ícone: <CategoryIcon name={icon} size={16} className="inline-flex align-middle" /></p>
        <div className="flex flex-wrap gap-1">
          {ICON_OPTIONS.map(e => (
            <button key={e} type="button" onClick={() => setIcon(e)}
              className={`p-1.5 rounded transition-all ${icon === e ? 'bg-wiki-navy/10 ring-1 ring-wiki-navy/30' : 'hover:bg-wiki-silver/40'}`}>
              <CategoryIcon name={e} size={16} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function ManageCategories() {
  const [categories, setCategories] = useState([])
  const [editingId, setEditingId]   = useState(null)
  const [showNew, setShowNew]       = useState(false)
  const [newLabel, setNewLabel]     = useState('')
  const [newIcon, setNewIcon]       = useState('book-open')
  const [saving, setSaving]         = useState(false)

  useEffect(() => {
    const unsub = subscribeToCategorias(setCategories)
    return () => unsub()
  }, [])

  async function handleSave(id, data) {
    // setDoc+merge: cria o documento de override se ainda não existir
    // (categorias padrão não têm doc no Firestore até serem editadas).
    const ref = doc(db, 'categories', id)
    const snap = await getDoc(ref)
    const payload = { ...data, updatedAt: serverTimestamp() }
    // A query usa orderBy('createdAt') e exclui docs sem o campo — garante na 1ª escrita.
    if (!snap.exists()) payload.createdAt = serverTimestamp()
    await setDoc(ref, payload, { merge: true })
    setEditingId(null)
  }

  async function handleDelete(cat) {
    if (!window.confirm(`Deletar categoria "${cat.label}"? Os artigos desta categoria não serão apagados.`)) return
    try {
      await deleteDoc(doc(db, 'categories', cat.id))
    } catch {
      alert('Erro ao deletar categoria.')
    }
  }

  async function handleCreate() {
    if (!newLabel.trim()) return
    setSaving(true)
    try {
      const id = slugifyCategory(newLabel)
      if (!id) return alert('Nome inválido para gerar o id.')
      await createCategory({ id, label: newLabel.trim(), icon: newIcon, custom: true })
      setNewLabel('')
      setNewIcon('book-open')
      setShowNew(false)
    } catch (err) {
      alert(err.message || 'Erro ao criar categoria.')
    } finally {
      setSaving(false)
    }
  }

  const customCats  = categories.filter(c => c.custom)
  const defaultCats = categories.filter(c => !c.custom)

  return (
    <div className="animate-fade-in">
      <Seo title="Gerir categorias" path="/manage-categories" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Gerir categorias</span>
      </div>

      <div className="p-5 max-w-2xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-5">
          Gerir categorias
        </h1>

        {/* Categorias customizadas */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-wiki-charcoal font-sans">Categorias criadas por você</h2>
            <button onClick={() => setShowNew(!showNew)}
              className="btn-wiki text-xs py-1.5">
              <Plus size={12} /> Nova categoria
            </button>
          </div>

          {showNew && (
            <div className="border border-wiki-teal/30 bg-wiki-teal/5 p-3 mb-3 space-y-3">
              <div className="flex items-center gap-2">
                <input type="text" value={newLabel} onChange={e => setNewLabel(e.target.value)}
                  placeholder="Nome da categoria..."
                  className="flex-1 border border-wiki-border px-3 py-1.5 text-sm text-wiki-charcoal focus:outline-none focus:border-wiki-navy bg-wiki-surface" />
                <button onClick={handleCreate} disabled={saving} className="btn-primary text-xs py-1.5">
                  {saving ? <Loader size={12} className="animate-spin" /> : <Plus size={12} />} Criar
                </button>
                <button onClick={() => setShowNew(false)} className="btn-wiki text-xs py-1.5"><X size={12} /></button>
              </div>
              <div>
                <p className="text-xs text-wiki-text-muted mb-1">Ícone: <CategoryIcon name={newIcon} size={16} className="inline-flex align-middle" /></p>
                <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                  {ICON_OPTIONS.map(e => (
                    <button key={e} type="button" onClick={() => setNewIcon(e)}
                      className={`p-1.5 rounded ${newIcon === e ? 'bg-wiki-navy/10 ring-1 ring-wiki-navy/30' : 'hover:bg-wiki-silver/40'}`}>
                      <CategoryIcon name={e} size={16} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {customCats.length === 0 ? (
            <p className="text-sm text-wiki-text-muted italic border border-wiki-border p-4 text-center">
              Nenhuma categoria criada ainda.
            </p>
          ) : (
            <div className="border border-wiki-border divide-y divide-wiki-border">
              {customCats.map(cat => (
                <div key={cat.id}>
                  {editingId === cat.id ? (
                    <div className="p-2">
                      <EditRow cat={cat} onSave={handleSave} onCancel={() => setEditingId(null)} />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 px-3 py-2.5 hover:bg-wiki-bg-sidebar transition-colors">
                      <CategoryIcon name={cat.icon} size={18} className="flex-shrink-0" />
                      <span className="flex-1 text-sm font-medium text-wiki-charcoal">{cat.label}</span>
                      <div className="flex gap-1">
                        <button onClick={() => setEditingId(cat.id)} className="p-1.5 text-wiki-text-muted hover:text-wiki-teal transition-colors rounded hover:bg-wiki-silver/40">
                          <Pencil size={13} />
                        </button>
                        <button onClick={() => handleDelete(cat)} className="p-1.5 text-wiki-text-muted hover:text-wiki-red transition-colors rounded hover:bg-wiki-silver/40">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Categorias padrão */}
        <div>
          <h2 className="text-base font-bold text-wiki-charcoal font-sans mb-3">Categorias padrão do sistema</h2>
          <p className="text-xs text-wiki-text-muted mb-3 italic">As categorias padrão não podem ser deletadas, mas o ícone e nome podem ser editados.</p>
          <div className="border border-wiki-border divide-y divide-wiki-border">
            {defaultCats.map(cat => (
              <div key={cat.id}>
                {editingId === cat.id ? (
                  <div className="p-2">
                    <EditRow cat={cat} onSave={handleSave} onCancel={() => setEditingId(null)} />
                  </div>
                ) : (
                  <div className="flex items-center gap-3 px-3 py-2.5 hover:bg-wiki-bg-sidebar transition-colors">
                    <CategoryIcon name={cat.icon} size={18} className="flex-shrink-0" />
                    <span className="flex-1 text-sm font-medium text-wiki-charcoal">{cat.label}</span>
                    <button onClick={() => setEditingId(cat.id)} className="p-1.5 text-wiki-text-muted hover:text-wiki-teal transition-colors rounded hover:bg-wiki-silver/40">
                      <Pencil size={13} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

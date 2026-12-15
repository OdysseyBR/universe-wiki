import { useState } from 'react'
import { X, Plus } from 'lucide-react'
import { createCategory, slugifyCategory } from '../lib/db'
import { CategoryIcon, ICON_OPTIONS } from '../lib/categoryIcons'

export default function CategoryModal({ onClose, onCreated }) {
  const [name, setName]   = useState('')
  const [icon, setIcon]   = useState('book-open')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!name.trim()) return alert('Nome é obrigatório.')
    setSaving(true)
    const id = slugifyCategory(name)
    if (!id) {
      alert('Nome inválido para gerar o id.')
      setSaving(false)
      return
    }
    try {
      await createCategory({ id, label: name.trim(), icon })
      onCreated({ id, label: name.trim(), icon })
      onClose()
    } catch (err) {
      alert(err.message || 'Erro ao criar categoria.')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-wiki-surface border border-wiki-border rounded-lg w-full max-w-md p-5 shadow-xl animate-fade-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-wiki-charcoal font-sans">Nova categoria</h2>
          <button onClick={onClose} className="text-wiki-text-muted hover:text-wiki-charcoal transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          {/* Nome */}
          <div>
            <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Nome *</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ex: Mitologia, Tecnologia..."
              className="w-full bg-wiki-surface border border-wiki-border rounded px-3 py-2 text-sm text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy"
              autoFocus
            />
          </div>

          {/* Ícone */}
          <div>
            <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">
              Ícone — selecionado: <CategoryIcon name={icon} size={16} className="inline-flex align-middle" />
            </label>
            <div className="grid grid-cols-10 gap-1 max-h-40 overflow-y-auto bg-wiki-bg-sidebar rounded p-2 border border-wiki-border">
              {ICON_OPTIONS.map(iconKey => (
                <button
                  key={iconKey}
                  type="button"
                  onClick={() => setIcon(iconKey)}
                  className={`p-1.5 rounded transition-all ${
                    icon === iconKey
                      ? 'bg-wiki-navy/10 ring-1 ring-wiki-navy/30 text-wiki-navy'
                      : 'hover:bg-wiki-silver/40 text-wiki-text-muted'
                  }`}
                >
                  <CategoryIcon name={iconKey} size={18} />
                </button>
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="flex items-center gap-3 p-3 bg-wiki-bg-infobox rounded border border-wiki-border">
            <CategoryIcon name={icon} size={20} className="text-wiki-navy" />
            <span className="text-sm text-wiki-charcoal">{name || 'Nome da categoria'}</span>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="btn-wiki">Cancelar</button>
          <button onClick={handleSave} disabled={saving} className="btn-primary">
            <Plus size={15} />
            {saving ? 'Criando...' : 'Criar categoria'}
          </button>
        </div>
      </div>
    </div>
  )
}

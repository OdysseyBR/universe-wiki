import { Plus, Trash2, Users } from 'lucide-react'
import ArticlePicker from './ArticlePicker'
import { RELATION_TYPES } from '../lib/articleUtils'

export default function RelationsEditor({ relations = [], onChange, articles = [] }) {
  function add() {
    onChange([...relations, { type: 'ally', code: '' }])
  }
  function remove(i) {
    onChange(relations.filter((_, idx) => idx !== i))
  }
  function update(i, field, value) {
    onChange(relations.map((r, idx) => idx === i ? { ...r, [field]: value } : r))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider flex items-center gap-1.5">
          <Users size={13} /> Relações (aliados, inimigos, afiliações)
        </label>
        <button type="button" onClick={add}
          className="flex items-center gap-1 text-xs text-wiki-teal hover:underline font-medium">
          <Plus size={12} /> Adicionar relação
        </button>
      </div>

      {relations.length === 0 ? (
        <div className="border border-dashed border-wiki-border p-3 text-center text-xs text-wiki-text-muted">
          Nenhuma relação. Use para conectar personagens, facções e famílias.
        </div>
      ) : (
        <div className="border border-wiki-border divide-y divide-wiki-border">
          {relations.map((rel, i) => (
            <div key={i} className="flex items-center gap-2 p-2 bg-wiki-surface">
              <select
                value={rel.type || 'ally'}
                onChange={e => update(i, 'type', e.target.value)}
                className="text-xs border border-wiki-border px-1.5 py-1 text-wiki-text bg-wiki-surface focus:outline-none w-28 flex-shrink-0"
              >
                {RELATION_TYPES.map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <ArticlePicker
                articles={articles}
                value={rel.code || ''}
                onChange={code => update(i, 'code', code)}
                placeholder="Artigo relacionado..."
                excludeIds={[]}
              />
              <button type="button" onClick={() => remove(i)}
                className="text-wiki-text-muted hover:text-wiki-red flex-shrink-0">
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

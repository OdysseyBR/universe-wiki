import { Plus, Trash2, Clock } from 'lucide-react'
import ArticlePicker from './ArticlePicker'

const MAX_EVENTS = 200

export default function TimelineEditor({ events = [], onChange, articles = [] }) {
  function add() {
    if (events.length >= MAX_EVENTS) return
    onChange([...events, { year: '', era: '', title: '', description: '', code: '' }])
  }
  function remove(i) {
    onChange(events.filter((_, idx) => idx !== i))
  }
  function update(i, field, value) {
    onChange(events.map((e, idx) => idx === i ? { ...e, [field]: value } : e))
  }
  function move(i, dir) {
    const target = i + dir
    if (target < 0 || target >= events.length) return
    const next = [...events]
    ;[next[i], next[target]] = [next[target], next[i]]
    onChange(next)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider flex items-center gap-1.5">
          <Clock size={13} /> Linha do tempo ({events.length}/{MAX_EVENTS})
        </label>
        <button type="button" onClick={add} disabled={events.length >= MAX_EVENTS}
          className="flex items-center gap-1 text-xs text-wiki-teal hover:underline font-medium disabled:opacity-40">
          <Plus size={12} /> Adicionar evento
        </button>
      </div>

      {events.length === 0 ? (
        <div className="border border-dashed border-wiki-border p-3 text-center text-xs text-wiki-text-muted">
          Nenhum evento. Os eventos daqui aparecem na página <strong>Linha do tempo</strong>.
        </div>
      ) : (
        <div className="space-y-2">
          {events.map((ev, i) => (
            <div key={i} className="border border-wiki-border bg-wiki-surface p-2 space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex flex-col gap-0.5 flex-shrink-0">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0}
                    className="text-wiki-text-muted hover:text-wiki-navy disabled:opacity-20 text-xs leading-none">▲</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === events.length - 1}
                    className="text-wiki-text-muted hover:text-wiki-navy disabled:opacity-20 text-xs leading-none">▼</button>
                </div>
                <input
                  type="number"
                  value={ev.year ?? ''}
                  onChange={e => update(i, 'year', e.target.value)}
                  placeholder="Ano"
                  className="w-24 text-xs border border-wiki-border px-2 py-1 text-wiki-text bg-wiki-surface focus:outline-none focus:border-wiki-navy flex-shrink-0"
                />
                <input
                  type="text"
                  value={ev.era || ''}
                  onChange={e => update(i, 'era', e.target.value)}
                  placeholder="Era / período (opcional)"
                  className="w-40 text-xs border border-wiki-border px-2 py-1 text-wiki-text bg-wiki-surface focus:outline-none focus:border-wiki-navy flex-shrink-0"
                />
                <input
                  type="text"
                  value={ev.title || ''}
                  onChange={e => update(i, 'title', e.target.value)}
                  placeholder="Título do evento..."
                  className="flex-1 min-w-0 text-xs border border-wiki-border px-2 py-1 text-wiki-charcoal bg-wiki-surface focus:outline-none focus:border-wiki-navy"
                />
                <button type="button" onClick={() => remove(i)}
                  className="text-wiki-text-muted hover:text-wiki-red flex-shrink-0">
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="flex items-start gap-2">
                <textarea
                  value={ev.description || ''}
                  onChange={e => update(i, 'description', e.target.value)}
                  placeholder="Descrição do evento (opcional)..."
                  rows={2}
                  className="flex-1 min-w-0 text-xs border border-wiki-border px-2 py-1 text-wiki-text bg-wiki-surface focus:outline-none focus:border-wiki-navy resize-none"
                />
                <div className="w-64 flex-shrink-0">
                  <ArticlePicker
                    articles={articles}
                    value={ev.code || ''}
                    onChange={code => update(i, 'code', code)}
                    placeholder="Artigo relacionado (opcional)"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

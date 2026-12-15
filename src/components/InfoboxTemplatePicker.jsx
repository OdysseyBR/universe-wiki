import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { INFOBOX_TEMPLATES, getInfoboxTemplate, applyInfoboxTemplate } from '../lib/infoboxTemplates'

export default function InfoboxTemplatePicker({ category, rows = [], onChange }) {
  const suggested = getInfoboxTemplate(category) ? category : ''
  const [choice, setChoice] = useState(suggested)

  useEffect(() => {
    setChoice(getInfoboxTemplate(category) ? category : '')
  }, [category])

  const template = INFOBOX_TEMPLATES[choice]
  const keys = Object.keys(INFOBOX_TEMPLATES)

  function apply() {
    if (!template) return
    const next = applyInfoboxTemplate(rows, template)
    if (next.length === rows.length) {
      alert('As linhas desse modelo já estão na infobox.')
      return
    }
    onChange(next)
  }

  return (
    <div className="border border-wiki-border bg-wiki-bg-sidebar p-3 space-y-2">
      <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider flex items-center gap-1.5">
        <Sparkles size={12} /> Modelo de infobox
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={choice}
          onChange={e => setChoice(e.target.value)}
          className="text-xs border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none focus:border-wiki-navy"
        >
          <option value="">Escolher modelo...</option>
          {keys.map(key => (
            <option key={key} value={key}>{INFOBOX_TEMPLATES[key].label}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={apply}
          disabled={!template}
          className="btn-wiki text-xs py-1.5 disabled:opacity-40"
        >
          Aplicar modelo
        </button>
        {suggested && choice === suggested && (
          <span className="text-[11px] text-wiki-text-muted italic">
            sugerido para esta categoria
          </span>
        )}
      </div>
      <p className="text-[11px] text-wiki-text-muted">
        Acrescenta as linhas do modelo que ainda não existem na infobox — não apaga nada.
      </p>
    </div>
  )
}

import { GitBranch } from 'lucide-react'
import { ArticleMultiPicker } from './ArticlePicker'

const EMPTY = { parents: [], spouses: [], children: [] }

export default function FamilyEditor({ family = EMPTY, onChange, articles = [], excludeIds = [] }) {
  const fam = { ...EMPTY, ...(family || {}) }

  function setField(field, values) {
    onChange({ ...fam, [field]: values })
  }

  return (
    <div className="space-y-4">
      <label className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider flex items-center gap-1.5">
        <GitBranch size={13} /> Família / Árvore genealógica
      </label>

      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <p className="text-xs font-semibold text-wiki-text-muted mb-1.5">Pais</p>
          <ArticleMultiPicker
            articles={articles}
            values={fam.parents}
            onChange={v => setField('parents', v)}
            placeholder="Adicionar pai/mãe..."
            excludeIds={excludeIds}
          />
        </div>
        <div>
          <p className="text-xs font-semibold text-wiki-text-muted mb-1.5">Cônjuges</p>
          <ArticleMultiPicker
            articles={articles}
            values={fam.spouses}
            onChange={v => setField('spouses', v)}
            placeholder="Adicionar cônjuge..."
            excludeIds={excludeIds}
          />
        </div>
        <div>
          <p className="text-xs font-semibold text-wiki-text-muted mb-1.5">Filhos</p>
          <ArticleMultiPicker
            articles={articles}
            values={fam.children}
            onChange={v => setField('children', v)}
            placeholder="Adicionar filho(a)..."
            excludeIds={excludeIds}
          />
        </div>
      </div>

      <p className="text-xs text-wiki-text-muted">
        As ligações aparecem como árvore genealógica na página do artigo.
      </p>
    </div>
  )
}

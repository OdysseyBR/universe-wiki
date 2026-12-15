import { Link } from 'react-router-dom'
import { Users } from 'lucide-react'
import { resolveRelations, RELATION_TYPES } from '../lib/articleUtils'

const STYLES = {
  teal: 'bg-wiki-teal/10 border-wiki-teal/30 text-wiki-teal',
  red: 'bg-wiki-red/10 border-wiki-red/30 text-wiki-red',
  navy: 'bg-wiki-navy/10 border-wiki-navy/30 text-wiki-navy',
  gold: 'bg-wiki-gold/15 border-wiki-gold/40 text-wiki-charcoal',
}

export default function RelationsView({ relations, index }) {
  const resolved = resolveRelations(relations, index)
  if (!resolved.length) return null

  const groups = RELATION_TYPES
    .map(type => ({
      ...type,
      items: resolved.filter(r => (r.type || 'affiliation') === type.id),
    }))
    .filter(g => g.items.length)

  return (
    <section className="clear-both mt-8">
      <h2 className="text-lg font-bold text-wiki-charcoal border-b border-wiki-border pb-1 mb-3 font-sans flex items-center gap-1.5">
        <Users size={17} /> Relações
      </h2>
      <div className="space-y-3">
        {groups.map(group => (
          <div key={group.id} className="flex flex-wrap items-start gap-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-wiki-text-muted mt-1 w-20 flex-shrink-0">
              {group.label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {group.items.map((rel, i) => {
                const label = rel.article?.title || rel.code
                const cls = `text-xs border rounded px-2 py-0.5 ${STYLES[group.color]}`
                return rel.article ? (
                  <Link key={`${rel.code}-${i}`} to={`/article/${rel.article.id}`} className={`${cls} hover:underline`}>
                    {label}
                  </Link>
                ) : (
                  <span key={`${rel.code}-${i}`} className={`${cls} border-dashed opacity-70`}>{label}</span>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

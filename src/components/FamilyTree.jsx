import { Link } from 'react-router-dom'
import { GitBranch } from 'lucide-react'
import { resolveFamily } from '../lib/articleUtils'

function Member({ item, highlight = false }) {
  const label = item.article?.title || item.code
  const base = 'text-xs border rounded px-2 py-1 inline-flex items-center'
  if (!item.article) {
    return <span className={`${base} border-dashed border-wiki-border text-wiki-text-muted`}>{label}</span>
  }
  return (
    <Link
      to={`/article/${item.article.id}`}
      className={`${base} ${highlight
        ? 'bg-wiki-navy text-white border-wiki-navy font-semibold'
        : 'bg-wiki-surface border-wiki-border text-wiki-link hover:border-wiki-teal'}`}
    >
      {label}
    </Link>
  )
}

function Row({ label, items, highlightId }) {
  if (!items?.length) return null
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[10px] uppercase tracking-wider font-bold text-wiki-text-muted">{label}</span>
      <div className="flex flex-wrap justify-center gap-1.5">
        {items.map(item => (
          <Member
            key={item.code}
            item={item}
            highlight={highlightId && item.article?.id === highlightId}
          />
        ))}
      </div>
    </div>
  )
}

export default function FamilyTree({ family, index, articleId }) {
  const resolved = resolveFamily(family, index)
  const hasAny = resolved.parents.length || resolved.spouses.length || resolved.children.length
  if (!hasAny) return null

  const connector = <div className="w-px h-4 bg-wiki-border mx-auto" aria-hidden="true" />

  return (
    <section className="clear-both mt-8">
      <h2 className="text-lg font-bold text-wiki-charcoal border-b border-wiki-border pb-1 mb-3 font-sans flex items-center gap-1.5">
        <GitBranch size={17} /> Família
      </h2>
      <div className="border border-wiki-border bg-wiki-bg-infobox p-4 space-y-1">
        <Row label="Pais" items={resolved.parents} highlightId={articleId} />
        {resolved.parents.length > 0 && connector}
        <Row label="Cônjuges" items={resolved.spouses} highlightId={articleId} />
        {resolved.children.length > 0 && connector}
        <Row label="Filhos" items={resolved.children} highlightId={articleId} />
      </div>
    </section>
  )
}

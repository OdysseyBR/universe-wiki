import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Shuffle } from 'lucide-react'
import { getPublishedArticles } from '../lib/db'
import Seo from '../components/Seo'

export default function RandomArticle() {
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    getPublishedArticles()
      .then(list => {
        if (!alive) return
        if (!list.length) {
          setError('Ainda não há artigos publicados para sortear.')
          return
        }
        const pick = list[Math.floor(Math.random() * list.length)]
        navigate(`/article/${pick.id}`, { replace: true })
      })
      .catch(() => { if (alive) setError('Não foi possível carregar os artigos.') })
    return () => { alive = false }
  }, [navigate])

  return (
    <div className="p-8 max-w-xl mx-auto text-center animate-fade-in">
      <Seo title="Artigo aleatório" description="Abra um artigo aleatório da Vaha Wiki." path="/special/random" noindex />
      <Shuffle size={28} className="mx-auto text-wiki-teal mb-3" />
      {error ? (
        <>
          <p className="text-sm text-wiki-text-muted italic mb-4">{error}</p>
          <Link to="/" className="wiki-link text-sm">← Voltar ao início</Link>
        </>
      ) : (
        <p className="text-sm text-wiki-text-muted animate-pulse">Sorteando um artigo…</p>
      )}
    </div>
  )
}

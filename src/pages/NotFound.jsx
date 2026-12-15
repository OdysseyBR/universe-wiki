import { Link } from 'react-router-dom'
import { Home, Search, ListTree, Shuffle, Compass } from 'lucide-react'
import Seo from '../components/Seo'

export default function NotFound() {
  return (
    <div className="animate-fade-in">
      <Seo title="Página não encontrada" description="A página que você procura não existe ou foi movida." noindex />
      <div className="p-8 max-w-lg mx-auto text-center">
        <div className="text-6xl font-bold text-wiki-navy/30 font-sans leading-none mb-2">404</div>
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans mb-3 flex items-center justify-center gap-2">
          <Compass size={22} /> Página não encontrada
        </h1>
        <p className="text-sm text-wiki-text-muted mb-6">
          O endereço que você tentou abrir não existe, foi movido ou o artigo ainda não foi publicado.
          Tente uma das opções abaixo:
        </p>
        <div className="grid sm:grid-cols-2 gap-2 text-left mb-6">
          <Link to="/" className="flex items-center gap-2 border border-wiki-border bg-wiki-bg-sidebar px-3 py-2.5 rounded text-sm text-wiki-link hover:border-wiki-teal transition-colors">
            <Home size={15} className="flex-shrink-0" /> Página principal
          </Link>
          <Link to="/search" className="flex items-center gap-2 border border-wiki-border bg-wiki-bg-sidebar px-3 py-2.5 rounded text-sm text-wiki-link hover:border-wiki-teal transition-colors">
            <Search size={15} className="flex-shrink-0" /> Buscar no wiki
          </Link>
          <Link to="/special/all" className="flex items-center gap-2 border border-wiki-border bg-wiki-bg-sidebar px-3 py-2.5 rounded text-sm text-wiki-link hover:border-wiki-teal transition-colors">
            <ListTree size={15} className="flex-shrink-0" /> Todas as páginas
          </Link>
          <Link to="/special/random" className="flex items-center gap-2 border border-wiki-border bg-wiki-bg-sidebar px-3 py-2.5 rounded text-sm text-wiki-link hover:border-wiki-teal transition-colors">
            <Shuffle size={15} className="flex-shrink-0" /> Artigo aleatório
          </Link>
        </div>
        <p className="text-xs text-wiki-text-muted">
          Dica: pressione <kbd className="text-[10px] font-mono border border-wiki-border bg-wiki-bg-sidebar px-1 py-0.5 rounded">Ctrl</kbd> +{' '}
          <kbd className="text-[10px] font-mono border border-wiki-border bg-wiki-bg-sidebar px-1 py-0.5 rounded">K</kbd> em qualquer página para abrir a busca rápida.
        </p>
      </div>
    </div>
  )
}

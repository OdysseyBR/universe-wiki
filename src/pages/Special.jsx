import { Link } from 'react-router-dom'
import {
  ListTree, Clock, GitBranch, FileWarning, Shuffle, History,
  Map as MapIcon, BookOpen, Info, FileText, ChevronRight, Flag,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import Seo from '../components/Seo'

const TOOLS = [
  { to: '/special/all', label: 'Todas as páginas', desc: 'Índice alfabético de todos os artigos publicados, com filtro por categoria e universo.', icon: ListTree },
  { to: '/special/recent', label: 'Mudanças recentes', desc: 'Os artigos atualizados mais recentemente, em ordem.', icon: Clock },
  { to: '/special/orphans', label: 'Páginas órfãs', desc: 'Artigos que nenhum outro artigo menciona.', icon: GitBranch },
  { to: '/special/broken', label: 'Links quebrados', desc: 'Menções [[...]] que apontam para artigos que ainda não existem.', icon: FileWarning },
  { to: '/special/random', label: 'Artigo aleatório', desc: 'Abre um artigo publicado ao acaso.', icon: Shuffle },
  { to: '/timeline', label: 'Linha do tempo', desc: 'Eventos históricos de todos os universos, em ordem cronológica.', icon: History },
  { to: '/maps', label: 'Mapas', desc: 'Mapas interativos com marcadores que levam aos artigos.', icon: MapIcon },
  { to: '/glossary', label: 'Glossário', desc: 'Termos e conceitos do universo, em ordem alfabética.', icon: BookOpen },
  { to: '/about', label: 'Sobre a Wiki', desc: 'O que é a Vaha Wiki, como navegar e como ela funciona.', icon: Info },
]

export default function Special() {
  const { isAdmin } = useAuth()
  const tools = isAdmin
    ? [
        ...TOOLS,
        { to: '/special/reports', label: 'Relatos de erros (admin)', desc: 'Erros e sugestões enviados pelos leitores, com fila de moderação.', icon: Flag },
        { to: '/special/drafts', label: 'Rascunhos (admin)', desc: 'Artigos salvos como rascunho — visíveis apenas para o admin.', icon: FileText },
      ]
    : TOOLS

  return (
    <div className="animate-fade-in">
      <Seo title="Ferramentas especiais" description="Ferramentas e páginas especiais da Vaha Wiki." path="/special" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Ferramentas especiais</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-4">
          Ferramentas especiais
        </h1>
        <p className="text-sm text-wiki-text-muted mb-5">
          Páginas de navegação e manutenção da wiki.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          {tools.map(tool => {
            const Icon = tool.icon
            return (
              <Link
                key={tool.to}
                to={tool.to}
                className="flex items-start gap-3 border border-wiki-border bg-wiki-bg-infobox p-4 rounded hover:border-wiki-teal transition-colors"
              >
                <Icon size={18} className="text-wiki-teal flex-shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-wiki-link">{tool.label}</div>
                  <p className="text-xs text-wiki-text-muted mt-1">{tool.desc}</p>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}

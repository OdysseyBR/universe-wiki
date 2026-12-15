import { Link } from 'react-router-dom'
import {
  ChevronRight, Info, BookOpen, Compass, Clock, Map as MapIcon, Users,
  GitBranch, Search, Shuffle, ListTree, FileText, Link2, TrendingUp, Command,
} from 'lucide-react'
import Seo from '../components/Seo'

const FEATURES = [
  { to: '/special/all', icon: ListTree, title: 'Todas as páginas', desc: 'Índice alfabético completo dos artigos publicados, com filtro por categoria e universo.' },
  { to: '/timeline', icon: Clock, title: 'Linha do tempo', desc: 'Eventos históricos cadastrados nos artigos, ordenados cronologicamente e filtráveis por universo ou era.' },
  { to: '/maps', icon: MapIcon, title: 'Mapas', desc: 'Mapas dos mundos com marcadores clicáveis que levam diretamente aos artigos.' },
  { to: '/glossary', icon: BookOpen, title: 'Glossário', desc: 'Definições rápidas de todos os termos e conceitos registrados na wiki.' },
  { to: '/special/recent', icon: TrendingUp, title: 'Mudanças recentes', desc: 'Os artigos atualizados mais recentemente, com data e categoria.' },
  { to: '/special/random', icon: Shuffle, title: 'Artigo aleatório', desc: 'Descubra um artigo publicado ao acaso.' },
]

export default function About() {
  return (
    <div className="animate-fade-in">
      <Seo title="Sobre a Wiki" description="Conheça a Vaha Wiki: o que é, como navegar, recursos disponíveis e ferramentas de manutenção." path="/about" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Sobre a Wiki</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-4 flex items-center gap-2">
          <Info size={22} /> Sobre a Vaha Wiki
        </h1>

        <div className="border border-wiki-border bg-wiki-bg-infobox p-4 mb-6 text-sm text-wiki-text leading-relaxed">
          A <strong>Vaha Wiki</strong> é uma enciclopédia digital dedicada a documentar universos literários —
          seus personagens, reinos, cidades, conflitos, criaturas, magias, objetos, famílias e acontecimentos.
          Todo o conteúdo é escrito e mantido pelo autor e seus colaboradores, e organizado para que o leitor
          consiga navegar tanto por categorias quanto pelas conexões entre os artigos.
        </div>

        <section className="mb-6">
          <h2 className="text-lg font-bold text-wiki-charcoal font-sans border-b border-wiki-border pb-1 mb-3 flex items-center gap-1.5">
            <Compass size={17} /> Como navegar
          </h2>
          <div className="space-y-3 text-sm text-wiki-text">
            <div className="flex items-start gap-2.5">
              <Search size={15} className="text-wiki-teal mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-wiki-charcoal">Busca e paleta de comandos (Ctrl+K):</strong> use a lupa no topo
                ou pressione <kbd className="text-[10px] font-mono border border-wiki-border bg-wiki-bg-sidebar px-1 py-0.5 rounded">Ctrl</kbd> +{' '}
                <kbd className="text-[10px] font-mono border border-wiki-border bg-wiki-bg-sidebar px-1 py-0.5 rounded">K</kbd> para
                buscar artigos por título, código ou tag e saltar rapidamente para qualquer página. Comece com <code className="font-mono text-xs">#</code> para buscar por tag.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Link2 size={15} className="text-wiki-teal mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-wiki-charcoal">Menções [[código]]:</strong> dentro do texto dos artigos, menções
                entre colchetes duplos viram links para outros artigos. Passe o mouse sobre uma menção para ver uma
                pré-visualização. Menções em vermelho apontam para artigos que ainda não existem e são listadas em{' '}
                <Link to="/special/broken" className="wiki-link">Links quebrados</Link>.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Users size={15} className="text-wiki-teal mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-wiki-charcoal">Conexões entre artigos:</strong> cada artigo pode ter uma seção
                de <em>Relações</em> (aliados, inimigos, afiliações), uma <em>Árvore genealógica</em> (pais, cônjuges
                e filhos) e uma <em>Linha do tempo</em> própria. No fim de cada página aparecem também os artigos{' '}
                <em>mencionados em</em> (backlinks) e a seção <em>Veja também</em> com artigos relacionados.
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <FileText size={15} className="text-wiki-teal mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-wiki-charcoal">Rascunhos:</strong> nem tudo que está na wiki já foi publicado.
                Artigos em rascunho ficam visíveis apenas para administradores, até que o autor os publique.
              </div>
            </div>
          </div>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-bold text-wiki-charcoal font-sans border-b border-wiki-border pb-1 mb-3">
            O que você encontra aqui
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {FEATURES.map(f => {
              const Icon = f.icon
              return (
                <Link key={f.to} to={f.to}
                  className="flex items-start gap-3 border border-wiki-border bg-wiki-bg-infobox p-3.5 rounded hover:border-wiki-teal transition-colors">
                  <Icon size={17} className="text-wiki-teal flex-shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-wiki-link">{f.title}</div>
                    <p className="text-xs text-wiki-text-muted mt-0.5">{f.desc}</p>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="text-lg font-bold text-wiki-charcoal font-sans border-b border-wiki-border pb-1 mb-3 flex items-center gap-1.5">
            <GitBranch size={17} /> Para administradores
          </h2>
          <ul className="list-disc ml-5 space-y-1.5 text-sm text-wiki-text">
            <li>Artigos são criados e editados pelo editor, com suporte a infobox, imagens, áudio, tabelas e importação/exportação em JSON.</li>
            <li>Cada tipo de artigo tem um <strong>modelo de infobox</strong> sugerido, que pode ser aplicado com um clique sem apagar o conteúdo já preenchido.</li>
            <li>A cada edição salva, a versão anterior vai para o <strong>histórico</strong> do artigo, com comparação (diff) lado a lado e opção de restaurar.</li>
            <li>Páginas de manutenção em <Link to="/special" className="wiki-link">Ferramentas especiais</Link> listam rascunhos, páginas órfãs, links quebrados e todas as páginas.</li>
            <li>Mapas são gerenciados em <span className="font-medium">Gerir mapas</span>; categorias e universos têm suas próprias telas de gerenciamento.</li>
          </ul>
        </section>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-wiki-border">
          <Link to="/" className="btn-primary text-xs py-1.5"><BookOpen size={13} /> Ir para a página principal</Link>
          <Link to="/special" className="btn-wiki text-xs py-1.5"><ListTree size={13} /> Ferramentas especiais</Link>
          <Link to="/glossary" className="btn-wiki text-xs py-1.5"><Command size={13} /> Glossário</Link>
        </div>
      </div>
    </div>
  )
}

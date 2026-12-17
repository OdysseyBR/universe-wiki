import { useState, useEffect, useRef } from 'react'
import { Outlet, NavLink, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { subscribeToCategorias } from '../lib/db'
import { getReports } from '../lib/reports'
import { CategoryIcon } from '../lib/categoryIcons'
import CommandPalette from './CommandPalette'
import {
  Search, Plus, LogOut, LogIn, Menu, X, User, Settings, Sun, Moon,
  Shuffle, ListTree, Clock, History, Map as MapIcon, BookOpen, Info,
  FileText, Network, Flag, Sparkles, Globe2,
} from 'lucide-react'

const navItem = 'flex items-center gap-2 px-2 py-1.5 text-sm text-wiki-link hover:bg-wiki-silver/40 rounded transition-colors'

export default function Layout() {
  const { user, isAdmin, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [categories, setCategories] = useState([])
  const [openReports, setOpenReports] = useState(0)
  const searchInputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const unsub = subscribeToCategorias(setCategories)
    return () => unsub()
  }, [])

  // Contador de relatos abertos no menu do admin (só o admin pode ler reports).
  useEffect(() => {
    let alive = true
    if (!isAdmin) { setOpenReports(0); return undefined }
    getReports()
      .then(list => { if (alive) setOpenReports(list.filter(r => (r.status || 'open') === 'open').length) })
      .catch(() => {})
    return () => { alive = false }
  }, [isAdmin])

  // Ctrl/Cmd+K abre a palette de comandos em qualquer página.
  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Ao abrir a busca, foca automaticamente no campo de digitação.
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus()
    }
  }, [searchOpen])

  function handleSearch(e) {
    e.preventDefault()
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`)
      setSearchQuery('')
      setSearchOpen(false)
      setSidebarOpen(false)
    }
  }

  function closeSearch() {
    setSearchOpen(false)
    setSearchQuery('')
  }

  return (
    <div className="min-h-screen flex flex-col">

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {/* Header */}
      <header className="relative bg-wiki-navy border-b border-wiki-navy-dark print:hidden">
        <div className="max-w-screen-xl mx-auto px-4 h-14 flex items-center justify-between gap-4">

          {/* Esquerda: menu mobile */}
          <div className="flex items-center flex-shrink-0">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="md:hidden text-white/80 hover:text-white">
              <Menu size={20} />
            </button>
          </div>

          {/* Direita: busca (lupa expansível) + tema + usuário */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Busca */}
            {searchOpen ? (
              <form onSubmit={handleSearch} className="flex items-center">
                <div className="flex">
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') closeSearch() }}
                    placeholder="Buscar no wiki... ou #tag"
                    className="w-40 sm:w-56 md:w-72 bg-white/10 border border-white/20 text-white placeholder-white/50 text-sm px-3 py-1.5 rounded-l focus:outline-none focus:bg-white/20"
                  />
                  <button type="submit" className="bg-wiki-teal hover:bg-wiki-teal-light border border-wiki-teal-dark text-white text-sm px-3 py-1.5 rounded-r transition-colors">
                    <Search size={14} />
                  </button>
                </div>
                <button type="button" onClick={closeSearch} className="ml-1.5 text-white/60 hover:text-white transition-colors">
                  <X size={16} />
                </button>
              </form>
            ) : (
              <button
                onClick={() => setSearchOpen(true)}
                className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors"
                aria-label="Buscar"
                title="Buscar (Ctrl+K)"
              >
                <Search size={18} />
              </button>
            )}

            {/* Tema claro/escuro */}
            <button
              onClick={toggleTheme}
              className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors"
              aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {/* Usuário */}
            {user ? (
              <div className="flex items-center gap-2">
                {user.photoURL
                  ? <img src={user.photoURL} alt="" className="w-7 h-7 rounded-full border border-white/30" />
                  : <User size={16} className="text-white/70" />
                }
                <span className="text-white/80 text-xs hidden md:block">{user.displayName}</span>
                {isAdmin && (
                  <Link to="/new" className="bg-wiki-gold text-wiki-navy-dark text-xs px-2 py-1 rounded font-semibold hover:opacity-90 transition-opacity flex items-center gap-1">
                    <Plus size={12} /> Novo artigo
                  </Link>
                )}
                <button onClick={logout} className="text-white/60 hover:text-white transition-colors ml-1">
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <Link to="/login" className="text-white/80 hover:text-white text-xs flex items-center gap-1 transition-colors">
                <LogIn size={14} /> Entrar
              </Link>
            )}
          </div>
        </div>

        {/* Logo centralizada (absoluta, para não ser empurrada pelos lados) */}
        <Link to="/" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center">
          <img src="/logo.svg" alt="Vaha Wiki" className="h-9 object-contain" />
        </Link>
      </header>

      {/* Body */}
      <div className="flex flex-1 max-w-screen-xl mx-auto w-full">

        {/* Sidebar */}
        <aside className={`
          fixed md:static top-0 left-0 h-full md:h-auto z-40 md:z-auto
          w-56 bg-wiki-bg-sidebar border-r border-wiki-border
          flex flex-col flex-shrink-0 overflow-y-auto
          transform transition-transform duration-200
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          md:translate-x-0 print:hidden
        `}>
          <div className="md:hidden flex items-center justify-between p-3 border-b border-wiki-border">
            <span className="font-semibold text-wiki-charcoal text-sm">Menu</span>
            <button onClick={() => setSidebarOpen(false)}><X size={18} /></button>
          </div>

          <nav className="p-3 space-y-4">
            <div>
              <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1 px-2">Navegação</p>
              <ul className="space-y-0.5">
                <li>
                  <Link to="/" onClick={() => setSidebarOpen(false)} className={navItem}>
                    Página principal
                  </Link>
                </li>
                <li>
                  <Link to="/search" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Search size={13} /> Buscar
                  </Link>
                </li>
                <li>
                  <Link to="/ask" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Sparkles size={13} /> Perguntar à IA
                  </Link>
                </li>
                <li>
                  <Link to="/special/random" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Shuffle size={13} /> Artigo aleatório
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1 px-2">Explorar</p>
              <ul className="space-y-0.5">
                <li>
                  <Link to="/special/all" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <ListTree size={13} /> Todas as páginas
                  </Link>
                </li>
                <li>
                  <Link to="/special/recent" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Clock size={13} /> Mudanças recentes
                  </Link>
                </li>
                <li>
                  <Link to="/timeline" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <History size={13} /> Linha do tempo
                  </Link>
                </li>
                <li>
                  <Link to="/atlas" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Globe2 size={13} /> Atlas de Valenmor
                  </Link>
                </li>
                <li>
                  <Link to="/maps" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <MapIcon size={13} /> Mapas
                  </Link>
                </li>
                <li>
                  <Link to="/glossary" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <BookOpen size={13} /> Glossário
                  </Link>
                </li>
                <li>
                  <Link to="/special" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Network size={13} /> Ferramentas especiais
                  </Link>
                </li>
                <li>
                  <Link to="/about" onClick={() => setSidebarOpen(false)} className={navItem}>
                    <Info size={13} /> Sobre a Wiki
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1 px-2">Categorias</p>
              <ul className="space-y-0.5">
                {categories.map(cat => (
                  <li key={cat.id} className="flex items-center group">
                    <NavLink
                      to={`/category/${cat.id}`}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex-1 flex items-center gap-1.5 px-2 py-1.5 text-sm rounded transition-colors ${
                          isActive
                            ? 'bg-wiki-navy/10 text-wiki-navy font-semibold border-l-2 border-wiki-navy pl-1.5'
                            : 'text-wiki-link hover:bg-wiki-silver/40'
                        }`
                      }
                    >
                      <CategoryIcon name={cat.icon} size={16} className="flex-shrink-0" />
                      <span className="flex-1">{cat.label}</span>
                    </NavLink>
                    {isAdmin && cat.custom && (
                      <Link to={`/edit-category/${cat.id}`} onClick={() => setSidebarOpen(false)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-wiki-text-muted hover:text-wiki-teal transition-all">
                        <Settings size={11} />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {isAdmin && (
              <div>
                <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1 px-2">Admin</p>
                <ul className="space-y-0.5">
                  <li>
                    <Link to="/new" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <Plus size={13} /> Novo artigo
                    </Link>
                  </li>
                  <li>
                    <Link to="/special/drafts" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <FileText size={13} /> Rascunhos
                    </Link>
                  </li>
                  <li>
                    <Link to="/special/reports" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <Flag size={13} /> Relatos
                      {openReports > 0 && (
                        <span className="ml-auto text-[10px] font-semibold bg-wiki-red text-white px-1.5 py-0.5 rounded-full leading-none">
                          {openReports}
                        </span>
                      )}
                    </Link>
                  </li>
                  <li>
                    <Link to="/manage-atlas" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <Globe2 size={13} /> Gerir atlas
                    </Link>
                  </li>
                  <li>
                    <Link to="/manage-maps" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <MapIcon size={13} /> Gerir mapas
                    </Link>
                  </li>
                  <li>
                    <Link to="/manage-categories" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <Settings size={13} /> Gerir categorias
                    </Link>
                  </li>
                  <li>
                    <Link to="/manage-universes" onClick={() => setSidebarOpen(false)} className={navItem + ' !text-wiki-teal font-medium'}>
                      <Settings size={13} /> Gerir universos
                    </Link>
                  </li>
                </ul>
              </div>
            )}

            <div className="md:hidden">
              <form onSubmit={handleSearch} className="flex">
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Buscar..." className="flex-1 border border-wiki-border text-sm px-2 py-1.5 rounded-l focus:outline-none text-wiki-text bg-wiki-surface" />
                <button type="submit" className="bg-wiki-navy text-white px-2 py-1.5 rounded-r"><Search size={13} /></button>
              </form>
            </div>
          </nav>
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        <main className="flex-1 min-w-0 bg-wiki-surface border-r border-wiki-border">
          <Outlet />
        </main>
      </div>

      <footer className="bg-wiki-bg-sidebar border-t border-wiki-border py-4 text-center print:hidden">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-wiki-text-muted">
          <Link to="/about" className="hover:underline">Sobre a Wiki</Link>
          <Link to="/glossary" className="hover:underline">Glossário</Link>
          <Link to="/timeline" className="hover:underline">Linha do tempo</Link>
          <Link to="/atlas" className="hover:underline">Atlas</Link>
          <Link to="/maps" className="hover:underline">Mapas</Link>
          <Link to="/special/all" className="hover:underline">Todas as páginas</Link>
        </div>
        <div className="flex items-center justify-center gap-2 mt-2">
          <img src="/logo-black.svg" alt="Vaha Wiki" className="h-5 object-contain opacity-60 dark:invert dark:opacity-80" />
          <p className="text-xs text-wiki-text-muted">Vaha Wiki</p>
        </div>
      </footer>
    </div>
  )
}

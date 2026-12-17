import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Category from './pages/Category'
import Article from './pages/Article'
import ArticleEditor from './pages/ArticleEditor'
import ArticleHistory from './pages/ArticleHistory'
import Search from './pages/Search'
import Ask from './pages/Ask'
import Login from './pages/Login'
import ManageCategories from './pages/ManageCategories'
import ManageUniverses from './pages/ManageUniverses'
import Special from './pages/Special'
import AllPages from './pages/AllPages'
import OrphanPages from './pages/OrphanPages'
import BrokenLinks from './pages/BrokenLinks'
import RecentChanges from './pages/RecentChanges'
import RandomArticle from './pages/RandomArticle'
import Drafts from './pages/Drafts'
import Reports from './pages/Reports'
import Timeline from './pages/Timeline'
import MapsList from './pages/MapsList'
import MapView from './pages/MapView'
import ManageMaps from './pages/ManageMaps'
import MapEditor from './pages/MapEditor'
import About from './pages/About'
import Glossary from './pages/Glossary'
import NotFound from './pages/NotFound'
import { useAuth } from './contexts/AuthContext'

// O Atlas carrega o MapLibre só quando a rota é aberta (bundle principal menor).
const Atlas = lazy(() => import('./pages/Atlas'))
const ManageAtlas = lazy(() => import('./pages/ManageAtlas'))

function ProtectedRoute({ children }) {
  const { isAdmin, loading } = useAuth()
  if (loading) return null
  return isAdmin ? children : <Navigate to="/" replace />
}

function AtlasSuspense({ children }) {
  return (
    <Suspense fallback={
      <div className="flex h-[60vh] items-center justify-center text-sm text-wiki-text-muted">
        Carregando o atlas...
      </div>
    }>
      {children}
    </Suspense>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="category/:cat" element={<Category />} />
        <Route path="article/:id" element={<Article />} />
        <Route path="article/:id/history" element={<ProtectedRoute><ArticleHistory /></ProtectedRoute>} />
        <Route path="search" element={<Search />} />
        <Route path="ask" element={<Ask />} />
        <Route path="new" element={<ProtectedRoute><ArticleEditor /></ProtectedRoute>} />
        <Route path="edit/:id" element={<ProtectedRoute><ArticleEditor /></ProtectedRoute>} />

        {/* Páginas especiais */}
        <Route path="special" element={<Special />} />
        <Route path="special/all" element={<AllPages />} />
        <Route path="special/orphans" element={<OrphanPages />} />
        <Route path="special/broken" element={<BrokenLinks />} />
        <Route path="special/recent" element={<RecentChanges />} />
        <Route path="special/random" element={<RandomArticle />} />
        <Route path="special/drafts" element={<ProtectedRoute><Drafts /></ProtectedRoute>} />
        <Route path="special/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />

        {/* Linha do tempo, atlas, mapas, glossário e sobre */}
        <Route path="timeline" element={<Timeline />} />
        <Route path="atlas" element={<AtlasSuspense><Atlas /></AtlasSuspense>} />
        <Route path="maps" element={<MapsList />} />
        <Route path="maps/:id" element={<MapView />} />
        <Route path="glossary" element={<Glossary />} />
        <Route path="about" element={<About />} />

        {/* Admin */}
        <Route path="manage-categories" element={<ProtectedRoute><ManageCategories /></ProtectedRoute>} />
        <Route path="manage-universes" element={<ProtectedRoute><ManageUniverses /></ProtectedRoute>} />
        <Route path="manage-atlas" element={<ProtectedRoute><AtlasSuspense><ManageAtlas /></AtlasSuspense></ProtectedRoute>} />
        <Route path="manage-maps" element={<ProtectedRoute><ManageMaps /></ProtectedRoute>} />
        <Route path="manage-maps/new" element={<ProtectedRoute><MapEditor /></ProtectedRoute>} />
        <Route path="manage-maps/:id" element={<ProtectedRoute><MapEditor /></ProtectedRoute>} />

        {/* 404 */}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

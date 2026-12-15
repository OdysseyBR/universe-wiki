// ─── Artigo: leitura completa renderizada nativamente ────────────────────────
// Título, infobox, índice, conteúdo (HtmlContent nativo), tabelas, relações,
// família, linha do tempo, "Mencionado em" e "Veja também". Menções [[código]]
// viram links que abrem outro artigo dentro do app.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Clipboard from 'expo-clipboard'
import { Ionicons } from '@expo/vector-icons'
import { useWikiData } from '../../src/context/WikiDataContext.jsx'
import { fetchArticle } from '../../src/lib/wiki.js'
import HtmlContent from '../../src/components/HtmlContent.jsx'
import ArticleCard from '../../src/components/ArticleCard.jsx'
import {
  Infobox, RichLists, RelationsList, FamilyList, ArticleTimeline,
} from '../../src/components/ArticleParts.jsx'
import { EmptyState, SkeletonList, SectionTitle } from '../../src/components/ui.jsx'
import { COLORS, RADIUS, MAX_WIDTH } from '../../src/lib/theme.js'
import { SITE_URL } from '../../../shared/site.js'
import { parseWikiLinks } from '../../../shared/wikilink.js'
import { parseContentHtml } from '../../../shared/contentblocks.js'
import { getBacklinks, getRelatedArticles } from '../../../shared/articleutils.js'
import { formatRelativeTime, formatDate } from '../../../shared/time.js'

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value
}

export default function ArticleScreen() {
  const router = useRouter()
  const params = useLocalSearchParams()
  const id = String(firstParam(params.id) || '')

  const {
    articles, byId, index, loading, refresh, categoryLabel, universeLabel,
  } = useWikiData()

  const [remote, setRemote] = useState(null)
  const [remoteChecked, setRemoteChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const scrollRef = useRef(null)
  const contentYRef = useRef(0)
  const headingYRef = useRef({})

  // Busca o artigo direto no Firestore quando ele não está na lista em memória
  // (link direto, cache antigo ou artigo recém-publicado).
  useEffect(() => {
    setRemote(null)
    setRemoteChecked(false)
    headingYRef.current = {}
  }, [id])

  const contextArticle = byId.get(id) || null

  useEffect(() => {
    if (loading || contextArticle || remoteChecked) return undefined
    let alive = true
    fetchArticle(id)
      .then(a => { if (alive) { setRemote(a); setRemoteChecked(true) } })
      .catch(() => { if (alive) { setRemote(null); setRemoteChecked(true) } })
    return () => { alive = false }
  }, [id, loading, contextArticle, remoteChecked])

  const article = contextArticle || remote

  const linked = useMemo(
    () => (article?.content ? parseWikiLinks(article.content, articles) : ''),
    [article, articles],
  )
  const parsed = useMemo(() => parseContentHtml(linked), [linked])

  const backlinks = useMemo(
    () => (article ? getBacklinks(article, articles) : []),
    [article, articles],
  )
  const related = useMemo(
    () => (article ? getRelatedArticles(article, articles, 6) : []),
    [article, articles],
  )

  const openArticle = useCallback((articleId) => {
    if (articleId && articleId !== id) router.push(`/article/${articleId}`)
  }, [router, id])

  const scrollToHeading = useCallback((anchor) => {
    if (!anchor) return
    const y = headingYRef.current[anchor]
    if (typeof y !== 'number') return
    scrollRef.current?.scrollTo({ y: Math.max(0, contentYRef.current + y - 12), animated: true })
  }, [])

  const onHeadingLayout = useCallback((headingId, y) => {
    headingYRef.current[headingId] = y
  }, [])

  async function onRefresh() {
    setBusy(true)
    try {
      await Promise.allSettled([
        refresh(),
        fetchArticle(id, { force: true })
          .then(a => { setRemote(a); setRemoteChecked(true) })
          .catch(() => {}),
      ])
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    if (!article) return
    try {
      await Clipboard.setStringAsync(`${SITE_URL}/article/${article.id}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch { /* área de transferência indisponível */ }
  }

  async function shareArticle() {
    if (!article) return
    try {
      await Share.share({
        title: article.title || 'Vaha Wiki',
        message: `${article.title || 'Artigo'} — Vaha Wiki\n${SITE_URL}/article/${article.id}`,
      })
    } catch { /* compartilhamento cancelado */ }
  }

  if (loading || (!article && !remoteChecked)) {
    return (
      <>
        <Stack.Screen options={{ title: 'Artigo' }} />
        <View style={st.stateWrap}>
          <SkeletonList count={3} />
        </View>
      </>
    )
  }

  if (!article) {
    return (
      <>
        <Stack.Screen options={{ title: 'Artigo' }} />
        <View style={st.stateWrap}>
          <EmptyState
            icon="document-text-outline"
            title="Artigo não encontrado"
            message="Esta página não existe, é um rascunho ou não está disponível sem conexão."
            actionLabel="Ir para o início"
            onAction={() => router.replace('/')}
          />
        </View>
      </>
    )
  }

  const catLabel = categoryLabel(article.category)
  const uniLabel = universeLabel(article.universe)
  const updatedLabel = formatRelativeTime(article.updatedAt)
  const createdLabel = formatDate(article.createdAt)
  const hasToc = parsed.toc.length >= 2
  const reportHref = { pathname: '/report', params: { article: article.id } }
  const askHref = { pathname: '/ask', params: { article: article.code || article.id } }

  return (
    <>
      <Stack.Screen options={{ title: article.title || 'Artigo' }} />
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: COLORS.bg }}
        contentContainerStyle={st.scroll}
        refreshControl={
          <RefreshControl refreshing={busy} onRefresh={onRefresh} tintColor={COLORS.teal} colors={[COLORS.teal]} />
        }
      >
        <View style={st.inner}>
          {/* Meta */}
          <View style={st.metaRow}>
            <Pressable
              onPress={() => router.push(`/category/${article.category}`)}
              style={({ pressed }) => [st.catChip, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
              accessibilityLabel={`Categoria ${catLabel}`}
            >
              <Ionicons name="folder-open-outline" size={12} color={COLORS.navy} />
              <Text style={st.catChipText}>{catLabel}</Text>
            </Pressable>
            {!!uniLabel && (
              <View style={st.uniChip}>
                <Ionicons name="globe-outline" size={11} color={COLORS.tealDark} />
                <Text style={st.uniChipText}>{uniLabel}</Text>
              </View>
            )}
            {!!updatedLabel && (
              <Text style={st.updatedText}>Atualizado {updatedLabel}</Text>
            )}
          </View>

          <Text style={st.title} accessibilityRole="header">{article.title}</Text>

          {Array.isArray(article.tags) && article.tags.length > 0 && (
            <View style={st.tagsRow}>
              {article.tags.map(tag => (
                <Pressable
                  key={tag}
                  onPress={() => router.push({ pathname: '/search', params: { q: `#${tag}` } })}
                  style={({ pressed }) => [st.tag, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Buscar por tag ${tag}`}
                >
                  <Text style={st.tagText}>#{tag}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Ações */}
          <View style={st.actionsRow}>
            <Pressable
              onPress={() => router.push(askHref)}
              style={({ pressed }) => [st.actionBtn, st.actionAsk, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              <Ionicons name="sparkles" size={13} color={COLORS.tealDark} />
              <Text style={[st.actionText, { color: COLORS.tealDark }]}>Perguntar à Vaha</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push(reportHref)}
              style={({ pressed }) => [st.actionBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              <Ionicons name="flag-outline" size={13} color={COLORS.muted} />
              <Text style={st.actionText}>Relatar erro</Text>
            </Pressable>
            <Pressable
              onPress={copyLink}
              style={({ pressed }) => [st.actionBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              <Ionicons name={copied ? 'checkmark' : 'link-outline'} size={13} color={copied ? COLORS.teal : COLORS.muted} />
              <Text style={[st.actionText, copied && { color: COLORS.teal }]}>{copied ? 'Link copiado!' : 'Copiar link'}</Text>
            </Pressable>
            <Pressable
              onPress={shareArticle}
              style={({ pressed }) => [st.actionBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              <Ionicons name="share-outline" size={13} color={COLORS.muted} />
              <Text style={st.actionText}>Compartilhar</Text>
            </Pressable>
          </View>

          {/* Infobox */}
          <Infobox article={article} />

          {/* Resumo */}
          {!!article.summary && (
            <View style={st.summaryBox}>
              <Text style={st.summaryText}>{article.summary}</Text>
            </View>
          )}

          {/* Índice */}
          {hasToc && (
            <View style={st.toc}>
              <Text style={st.tocTitle}>Índice</Text>
              {parsed.toc.map((item, i) => (
                <Pressable
                  key={item.id}
                  onPress={() => scrollToHeading(item.id)}
                  style={({ pressed }) => [st.tocRow, item.level === 3 && { paddingLeft: 22 }, pressed && { opacity: 0.65 }]}
                  accessibilityRole="button"
                >
                  <Text style={st.tocBullet}>{item.level === 2 ? `${parsed.toc.slice(0, i + 1).filter(t => t.level === 2).length}.` : '·'}</Text>
                  <Text style={st.tocText}>{item.text}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Conteúdo */}
          <View
            onLayout={(e) => { contentYRef.current = e.nativeEvent.layout.y }}
            style={{ marginTop: 6 }}
          >
            {article.content ? (
              <HtmlContent
                parsed={parsed}
                onWikiLink={openArticle}
                onAnchor={scrollToHeading}
                onHeadingLayout={onHeadingLayout}
              />
            ) : (
              <Text style={st.emptyContent}>Sem conteúdo ainda.</Text>
            )}
          </View>

          {/* Listas detalhadas */}
          <RichLists lists={article.richLists} />

          {/* Relações */}
          <RelationsList relations={article.relations} index={index} onOpenArticle={openArticle} />

          {/* Família */}
          <FamilyList family={article.family} index={index} articleId={article.id} onOpenArticle={openArticle} />

          {/* Linha do tempo do artigo */}
          <ArticleTimeline
            events={article.timeline}
            index={index}
            onOpenArticle={openArticle}
            onOpenFull={() => router.push('/timeline')}
          />

          {/* Backlinks */}
          {backlinks.length > 0 && (
            <View style={st.section}>
              <SectionTitle title="Mencionado em" icon="git-branch-outline" />
              <View style={st.wrap}>
                {backlinks.map(b => (
                  <Pressable
                    key={b.id}
                    onPress={() => openArticle(b.id)}
                    style={({ pressed }) => [st.backlinkChip, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="arrow-forward" size={11} color={COLORS.link} />
                    <Text style={st.backlinkText}>{b.title}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Relacionados */}
          {related.length > 0 && (
            <View style={st.section}>
              <SectionTitle title="Veja também" icon="albums-outline" />
              {related.map(r => (
                <ArticleCard
                  key={r.id}
                  article={r}
                  onPress={() => openArticle(r.id)}
                  categoryLabel={categoryLabel(r.category)}
                  universeLabel={universeLabel(r.universe)}
                />
              ))}
            </View>
          )}

          {/* Rodapé */}
          <View style={st.footer}>
            {!!createdLabel && (
              <Text style={st.footerText}>Esta página foi criada em {createdLabel}.</Text>
            )}
            <Pressable onPress={() => router.push(reportHref)} style={st.footerLink} hitSlop={6} accessibilityRole="button">
              <Ionicons name="flag-outline" size={12} color={COLORS.teal} />
              <Text style={st.footerLinkText}>Encontrou um erro? Relate aqui</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </>
  )
}

const st = StyleSheet.create({
  stateWrap: { flex: 1, backgroundColor: COLORS.bg, padding: 20, justifyContent: 'center' },
  scroll: { paddingBottom: 36 },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14 },

  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, marginBottom: 8 },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#e8eef3', borderWidth: 1, borderColor: '#c5d3df',
    borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3,
  },
  catChipText: { fontSize: 11.5, fontWeight: '700', color: COLORS.navy },
  uniChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.tealTint, borderWidth: 1, borderColor: '#b9d6d6',
    borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3,
  },
  uniChipText: { fontSize: 11.5, fontWeight: '600', color: COLORS.tealDark },
  updatedText: { fontSize: 11, color: COLORS.faint },

  title: {
    fontSize: 25, fontWeight: '800', color: COLORS.charcoal, lineHeight: 31,
    borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 10, marginBottom: 10,
  },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  tag: {
    backgroundColor: COLORS.sidebar, borderWidth: 1, borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.sm, paddingHorizontal: 7, paddingVertical: 2,
  },
  tagText: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600' },

  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.sm, paddingHorizontal: 9, paddingVertical: 6,
  },
  actionAsk: { backgroundColor: COLORS.tealTint, borderColor: '#b9d6d6' },
  actionText: { fontSize: 12, fontWeight: '600', color: COLORS.muted },

  summaryBox: {
    borderLeftWidth: 4, borderLeftColor: COLORS.teal, backgroundColor: COLORS.infobox,
    borderRadius: 4, paddingVertical: 9, paddingHorizontal: 12, marginBottom: 14,
  },
  summaryText: { fontSize: 14, color: COLORS.text, lineHeight: 21, fontStyle: 'italic' },

  toc: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 14,
  },
  tocTitle: {
    fontSize: 13, fontWeight: '700', color: COLORS.charcoal, marginBottom: 6,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderSoft, paddingBottom: 5,
  },
  tocRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingVertical: 3.5 },
  tocBullet: { fontSize: 12.5, color: COLORS.muted, fontWeight: '700', minWidth: 16 },
  tocText: { flex: 1, fontSize: 13, color: COLORS.link, fontWeight: '600', lineHeight: 18 },

  emptyContent: { fontSize: 14, color: COLORS.muted, fontStyle: 'italic', paddingVertical: 8 },

  section: { marginTop: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  backlinkChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: COLORS.sidebar, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.sm, paddingHorizontal: 9, paddingVertical: 5,
  },
  backlinkText: { fontSize: 12, color: COLORS.link, fontWeight: '600' },

  footer: {
    marginTop: 26, paddingTop: 14, borderTopWidth: 1, borderTopColor: COLORS.border,
    gap: 8,
  },
  footerText: { fontSize: 12, color: COLORS.muted, lineHeight: 17 },
  footerLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  footerLinkText: { fontSize: 12.5, color: COLORS.teal, fontWeight: '600' },
})

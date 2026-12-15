// ─── Renderizador nativo do HTML da wiki / respostas da IA ───────────────────
// Sem WebView e sem DOM: shared/contentblocks.js transforma o HTML em blocos e
// trechos, e aqui cada bloco vira <Text>/<View>/<Image> do React Native.
// Menções [[código]] (links /article/{id}) viram toques que abrem o artigo
// dentro do app; links externos abrem no navegador.

import { useMemo } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { parseContentHtml } from '../../../shared/contentblocks.js'
import { WIKI_URL } from '../lib/config.js'
import { COLORS, FONT, RADIUS } from '../lib/theme.js'

function openUrl(href) {
  if (!href) return
  Linking.openURL(href).catch(() => {})
}

function Inlines({ inlines, ctx }) {
  const items = inlines || []
  return items.map((item, i) => renderInline(item, i, ctx))
}

function renderInline(item, key, ctx) {
  if (!item) return null
  if (item.type === 'text') {
    const style = []
    if (item.bold) style.push(st.bold)
    if (item.italic) style.push(st.italic)
    if (item.strike) style.push(st.strike)
    if (item.underline) style.push(st.underline)
    if (item.code) style.push(st.inlineCode)
    if (!style.length) return item.text
    return <Text key={key} style={style}>{item.text}</Text>
  }
  if (item.type === 'break') return '\n'

  const children = (item.inlines || []).map((child, i) => renderInline(child, i, ctx))

  if (item.type === 'wiki') {
    return (
      <Text
        key={key}
        style={st.link}
        onPress={() => ctx.onWikiLink?.(item.id)}
        accessibilityRole="link"
      >
        {children}
      </Text>
    )
  }
  if (item.type === 'anchor') {
    return (
      <Text
        key={key}
        style={st.link}
        onPress={() => ctx.onAnchor?.(item.anchor)}
        accessibilityRole="link"
      >
        {children}
      </Text>
    )
  }
  if (item.type === 'link') {
    return (
      <Text key={key} style={st.link} onPress={() => openUrl(item.href)} accessibilityRole="link">
        {children}
      </Text>
    )
  }
  if (item.type === 'path') {
    return (
      <Text
        key={key}
        style={st.link}
        onPress={() => openUrl(item.path.startsWith('/') ? `${WIKI_URL}${item.path}` : item.path)}
        accessibilityRole="link"
      >
        {children}
      </Text>
    )
  }
  if (item.type === 'broken') {
    return <Text key={key} style={st.broken}>{children}</Text>
  }
  return <Text key={key}>{children}</Text>
}

function ListBlock({ block, ctx }) {
  const counters = []
  return (
    <View style={st.listWrap}>
      {(block.items || []).map((item, i) => {
        const depth = Math.max(0, Number(item.depth) || 0)
        let marker
        if (block.ordered) {
          counters[depth] = (counters[depth] || ((Number(block.start) || 1) - 1)) + 1
          for (let d = depth + 1; d < counters.length; d++) counters[d] = 0
          marker = `${counters[depth]}.`
        } else {
          marker = depth === 0 ? '•' : '◦'
        }
        return (
          <View key={i} style={[st.listRow, { paddingLeft: depth * 18 }]}>
            <Text style={[st.listMarker, block.ordered && { minWidth: 22 }]}>{marker}</Text>
            <Text style={[st.p, { flex: 1 }]}>
              <Inlines inlines={item.inlines} ctx={ctx} />
            </Text>
          </View>
        )
      })}
    </View>
  )
}

function TableBlock({ block, ctx }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tableScroll}>
      <View style={st.table}>
        {(block.rows || []).map((row, ri) => (
          <View key={ri} style={[st.tr, row.header && st.trHeader]}>
            {(row.cells || []).map((cell, ci) => (
              <View key={ci} style={[st.td, row.header && st.tdHeader]}>
                <Text style={[st.tdText, row.header && st.tdTextHeader]}>
                  <Inlines inlines={cell} ctx={ctx} />
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  )
}

function Block({ block, ctx, compact }) {
  if (!block) return null
  switch (block.type) {
    case 'heading': {
      const level = Math.min(4, Math.max(1, block.level || 2))
      return (
        <Text
          style={[
            st.h,
            st[`h${level}`],
            compact && st.hCompact,
            level <= 2 && st.hBorder,
          ]}
          onLayout={block.id && ctx.onHeadingLayout
            ? (e) => ctx.onHeadingLayout(block.id, e.nativeEvent.layout.y)
            : undefined}
          accessibilityRole="header"
        >
          <Inlines inlines={block.inlines} ctx={ctx} />
        </Text>
      )
    }
    case 'paragraph':
      return (
        <Text style={[st.p, compact && st.pCompact]}>
          <Inlines inlines={block.inlines} ctx={ctx} />
        </Text>
      )
    case 'list':
      return <ListBlock block={block} ctx={ctx} />
    case 'quote':
      return (
        <View style={st.quote}>
          <Blocks blocks={block.blocks} ctx={ctx} compact={compact} />
        </View>
      )
    case 'code':
      return (
        <View style={st.codeBlock}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Text style={st.codeText}>{block.text}</Text>
          </ScrollView>
        </View>
      )
    case 'divider':
      return <View style={st.hr} />
    case 'image': {
      const uri = block.src.startsWith('/') ? `${WIKI_URL}${block.src}` : block.src
      return (
        <Image
          source={{ uri }}
          style={st.image}
          contentFit="contain"
          transition={150}
          accessibilityLabel={block.alt || 'Imagem do artigo'}
        />
      )
    }
    case 'table':
      return <TableBlock block={block} ctx={ctx} />
    default:
      return null
  }
}

function Blocks({ blocks, ctx, compact }) {
  return (blocks || []).map((block, i) => (
    <Block key={`${block.type}-${block.id || i}`} block={block} ctx={ctx} compact={compact} />
  ))
}

// `parsed` é opcional: quando a tela já chamou parseContentHtml (para usar o
// índice/toc), passa o resultado pronto e evitamos analisar o HTML duas vezes.
export default function HtmlContent({ html, parsed, onWikiLink, onAnchor, onHeadingLayout, style, compact = false }) {
  const { blocks } = useMemo(() => parsed || parseContentHtml(html), [parsed, html])
  const ctx = useMemo(() => ({ onWikiLink, onAnchor, onHeadingLayout }), [onWikiLink, onAnchor, onHeadingLayout])
  if (!blocks.length) return null
  return (
    <View style={style}>
      <Blocks blocks={blocks} ctx={ctx} compact={compact} />
    </View>
  )
}

const st = StyleSheet.create({
  p: { fontSize: 14.5, lineHeight: 23, color: COLORS.text, marginBottom: 10 },
  pCompact: { fontSize: 14, lineHeight: 22, marginBottom: 8 },
  bold: { fontWeight: '700', color: COLORS.charcoal },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  underline: { textDecorationLine: 'underline' },
  inlineCode: {
    fontFamily: FONT.mono,
    fontSize: 13,
    backgroundColor: COLORS.sidebar,
    color: COLORS.charcoal,
  },
  link: { color: COLORS.link, fontWeight: '600', textDecorationLine: 'underline' },
  broken: { color: COLORS.red, textDecorationLine: 'underline' },

  h: { fontWeight: '700', color: COLORS.charcoal, marginTop: 18, marginBottom: 6 },
  h1: { fontSize: 21 },
  h2: { fontSize: 19 },
  h3: { fontSize: 17 },
  h4: { fontSize: 15.5 },
  hCompact: { marginTop: 12 },
  hBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 4 },

  listWrap: { marginBottom: 8 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 },
  listMarker: { width: 16, fontSize: 14.5, lineHeight: 23, color: COLORS.teal, fontWeight: '700' },

  quote: {
    borderLeftWidth: 4,
    borderLeftColor: COLORS.teal,
    backgroundColor: COLORS.infobox,
    paddingLeft: 12,
    paddingRight: 10,
    paddingTop: 4,
    paddingBottom: 2,
    marginBottom: 10,
    borderRadius: 4,
  },

  codeBlock: {
    backgroundColor: COLORS.sidebar,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    borderRadius: RADIUS.sm,
    padding: 10,
    marginBottom: 10,
  },
  codeText: { fontFamily: FONT.mono, fontSize: 12.5, color: COLORS.charcoal, lineHeight: 18 },

  hr: { height: 1, backgroundColor: COLORS.border, marginVertical: 14 },
  image: { width: '100%', height: 210, borderRadius: RADIUS.sm, marginBottom: 10, backgroundColor: COLORS.sidebar },

  tableScroll: { marginBottom: 12 },
  table: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, overflow: 'hidden' },
  tr: { flexDirection: 'row', backgroundColor: COLORS.surface },
  trHeader: { backgroundColor: COLORS.navy },
  td: { minWidth: 96, maxWidth: 230, paddingHorizontal: 10, paddingVertical: 7, borderRightWidth: 1, borderRightColor: COLORS.borderSoft },
  tdHeader: { borderRightColor: 'rgba(255,255,255,0.2)' },
  tdText: { fontSize: 12.5, color: COLORS.text, lineHeight: 18 },
  tdTextHeader: { color: COLORS.white, fontWeight: '700' },
})

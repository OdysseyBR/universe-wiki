import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { createArticle, updateArticle, getArticle, getAllArticles, subscribeToCategorias, slugifyCategory } from '../lib/db'
import { useUniverses } from '../lib/universes'
import { serializeArticle, parseArticleFile } from '../../shared/articlefile'
import { generateCode, uniqueCode, slugifyCode } from '../../shared/wikilink'
import { CategoryIcon } from '../lib/categoryIcons'
import CategoryModal from '../components/CategoryModal'
import UniverseSelector from '../components/UniverseSelector'
import InfoboxEditor from '../components/InfoboxEditor'
import RichListEditor from '../components/RichList'
import { Bold, Italic, List, ListOrdered, Quote, Minus, Heading2, Heading3, ArrowLeft, Save, Loader, Plus, Upload, Download, AtSign, Copy, Check } from 'lucide-react'
import Seo from '../components/Seo'

function ToolbarBtn({ onClick, active, title, children }) {
  return (
    <button type="button" onClick={onClick} title={title}
      className={`p-1.5 rounded transition-colors text-sm ${active ? 'bg-wiki-navy/10 text-wiki-navy' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'}`}>
      {children}
    </button>
  )
}

export default function ArticleEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isEditing = Boolean(id)

  const [title, setTitle]                     = useState('')
  const [summary, setSummary]                 = useState('')
  const [category, setCategory]               = useState(searchParams.get('category') || 'characters')
  const [code, setCode]                       = useState('')
  const [codeTouched, setCodeTouched]         = useState(false)
  const [tags, setTags]                       = useState('')
  const [infoboxImages, setInfoboxImages]     = useState(['', '', ''])
  const [infoboxAudio, setInfoboxAudio]       = useState('')
  const [infobox, setInfobox]                 = useState([])
  const [richLists, setRichLists]             = useState([])
  const [universe, setUniverse]               = useState('geral')
  const [saving, setSaving]                   = useState(false)
  const [loading, setLoading]                 = useState(isEditing)
  const [categories, setCategories]           = useState([])
  const [showCatModal, setShowCatModal]       = useState(false)
  const [allArticles, setAllArticles]         = useState([])
  const [showMention, setShowMention]         = useState(false)
  const [mentionQuery, setMentionQuery]       = useState('')
  const [codeCopied, setCodeCopied]           = useState(false)
  const fileInputRef                          = useRef(null)
  const universes                             = useUniverses()

  useEffect(() => {
    const unsub = subscribeToCategorias(setCategories)
    return () => unsub()
  }, [])

  // Lista de artigos: alimenta o picker de menções e a checagem de unicidade
  // do código (recarregada fresca em handleSave antes de gravar).
  useEffect(() => {
    getAllArticles().then(setAllArticles).catch(() => {})
  }, [])

  // O código acompanha o título enquanto o admin não editar o campo na mão —
  // a partir daí ele é seu (edição manual marca codeTouched).
  useEffect(() => {
    if (!codeTouched) setCode(generateCode(title))
  }, [title, codeTouched])

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: 'Escreva o conteúdo do artigo aqui... Use [[código]] para mencionar outro artigo.' }),
    ],
    editorProps: { attributes: { class: 'tiptap-editor' } },
  })

  useEffect(() => {
    if (isEditing && editor) {
      getArticle(id).then(data => {
        if (data) {
          setTitle(data.title || '')
          setSummary(data.summary || '')
          setCategory(data.category || 'characters')
          setTags((data.tags || []).join(', '))
          setInfoboxImages(Array.isArray(data.infoboxImages) && data.infoboxImages.length === 3 ? data.infoboxImages : ['', '', ''])
          setInfoboxAudio(data.infoboxAudio || '')
          setInfobox(data.infobox || [])
          setRichLists(data.richLists || [])
          setUniverse(data.universe || 'geral')
          setCode(data.code || '')
          setCodeTouched(Boolean(data.code))
          editor.commands.setContent(data.content || '')
        }
        setLoading(false)
      })
    }
  }, [id, editor])

  async function handleSave() {
    if (!title.trim()) return alert('O título é obrigatório.')
    setSaving(true)

    // ── Código único da menção ──
    // Busca a lista fresca (não a carregada na abertura) para a unicidade
    // valer mesmo se outro artigo foi criado nesse meio-tempo.
    const fresh = await getAllArticles().catch(() => allArticles)
    let finalCode = slugifyCode(code) || generateCode(title) || 'artigo'
    const others = fresh.filter(a => a.id !== id)
    const taken = others.find(a => (a.code || '').toLowerCase() === finalCode)
    if (taken) {
      const suggestion = uniqueCode(finalCode, others.map(a => a.code || ''))
      const okUse = confirm(
        `O código "${finalCode}" já é usado pelo artigo "${taken.title}".\n\n` +
        `Usar "${suggestion}" neste artigo?`
      )
      if (!okUse) { setSaving(false); return }
      finalCode = suggestion
      setCode(finalCode)
      setCodeTouched(true)
    }

    const data = {
      title: title.trim(),
      summary: summary.trim(),
      category,
      code: finalCode,
      tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      content: editor?.getHTML() || '',
      infoboxImages,
      infoboxAudio: infoboxAudio || '',
      infobox: (infobox || []).filter(r => r?.label?.trim() || r?.value?.trim()),
      richLists: (richLists || []).map(l => ({
        ...l,
        columns: l.columns || [],
        rows: (l.rows || []).map(r => ({ ...r, cells: r.cells || [] }))
      })),
      universe: universe || 'geral',
    }
    try {
      if (isEditing) { await updateArticle(id, data); navigate(`/article/${id}`) }
      else { const ref = await createArticle(data); navigate(`/article/${ref.id}`) }
    } catch { alert('Erro ao salvar.'); setSaving(false) }
  }

  // ── Exportar: baixa o artigo atual como arquivo .json ──────────────────────
  // Mídia fica de fora por contrato (shared/articlefile.js): infoboxImages e
  // infoboxAudio não entram, <img> sai do content e células de coluna image
  // viram "" (a coluna é preservada).
  function handleExport() {
    if (!title.trim()) { alert('Preencha o título antes de exportar — um arquivo sem título não pode ser importado de volta.'); return }
    const file = serializeArticle({
      title,
      summary,
      category,
      universe,
      code,
      tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      content: editor?.getHTML() || '',
      infobox,
      richLists,
    })
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${slugifyCategory(title) || 'artigo'}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // ── Importar: lê um .json e PREENCHE o editor para revisão ────────────────
  // Nunca salva às cegas: o admin confere, envia as imagens/áudio que faltam
  // pelos campos normais e clica Salvar. Nunca toca em infoboxImages/
  // infoboxAudio — no modo editar, a mídia atual é preservada.
  async function handleImportFile(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!file) return
    let text
    try { text = await file.text() } catch { alert('Não foi possível ler o arquivo.'); return }

    const result = parseArticleFile(text, {
      categories,
      universes,
      // Códigos de OUTROS artigos: se o arquivo trouxer um já usado, avisa
      // antes de preencher (a trava definitiva continua no salvar).
      codes: allArticles.filter(a => a.id !== id).map(a => a.code || '').filter(Boolean),
    })
    if (!result.ok) {
      alert(`Não foi possível importar "${file.name}":\n\n• ${result.errors.join('\n• ')}`)
      return
    }
    const a = result.article
    const avisos = result.warnings.length ? `\n\nAvisos:\n• ${result.warnings.join('\n• ')}` : ''
    const ok = confirm(
      `Importar "${a.title}"? O conteúdo atual do editor será substituído.${avisos}` +
      '\n\nImagens e áudio não vêm no arquivo — envie-os pelos campos após a importação.'
    )
    if (!ok) return

    setTitle(a.title)
    setSummary(a.summary)
    setCategory(a.category)
    setUniverse(a.universe)
    setCode(a.code || '')
    setCodeTouched(Boolean(a.code))
    setTags(a.tags.join(', '))
    setInfobox(a.infobox)
    setRichLists(a.richLists)
    editor?.commands.setContent(a.content)
  }

  // ── Menções ────────────────────────────────────────────────────────────────

  // Copia a menção [[código]] pronta pra colar em outro artigo.
  async function copyMention() {
    const c = code.trim()
    if (!c) return
    try {
      await navigator.clipboard.writeText(`[[${c}]]`)
      setCodeCopied(true)
      setTimeout(() => setCodeCopied(false), 1500)
    } catch { /* clipboard indisponível */ }
  }

  // Insere [[código]] (ou [[Título]] no artigo antigo ainda sem código)
  // no cursor do editor.
  function insertMention(article) {
    const target = article.code || article.title
    editor?.chain().focus().insertContent(`[[${target}]]`).run()
    setShowMention(false)
    setMentionQuery('')
  }

  // Migração dos artigos antigos: gera e SALVA códigos para quem ainda não
  // tem (unicidade garantida pela ordem — os repetidos ganham -2, -3…).
  async function backfillCodes() {
    const missing = allArticles.filter(a => !a.code)
    if (!missing.length) return
    if (!confirm(`Gerar códigos para ${missing.length} artigo(s)? Será salvo automaticamente.`)) return
    try {
      const used = allArticles.map(a => a.code || '').filter(Boolean)
      for (const a of missing) {
        const c = uniqueCode(generateCode(a.title) || 'artigo', used)
        used.push(c)
        await updateArticle(a.id, { code: c })
      }
      setAllArticles(await getAllArticles())
      alert('Códigos gerados com sucesso!')
    } catch {
      alert('Erro ao gerar códigos. Tente novamente.')
    }
  }

  // Conflito do código digitado com outro artigo (aviso em tempo real).
  const codeConflict = (() => {
    const c = code.trim().toLowerCase()
    if (!c) return null
    return allArticles.find(a => a.id !== id && (a.code || '').toLowerCase() === c) || null
  })()

  // Lista filtrada do picker de menções.
  const mentionList = allArticles.filter(a => {
    const q = mentionQuery.trim().toLowerCase()
    if (!q) return true
    return (a.title || '').toLowerCase().includes(q) || (a.code || '').toLowerCase().includes(q)
  })

  const missingCodeCount = allArticles.filter(a => !a.code).length

  if (loading) return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-wiki-teal" /></div>

  return (
    <div className="animate-fade-in">
      <Seo title="Editor de artigo" noindex />
      {showCatModal && (
        <CategoryModal onClose={() => setShowCatModal(false)} onCreated={cat => setCategory(cat.id)} />
      )}

      {/* Topbar */}
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-wiki-text-muted hover:text-wiki-charcoal transition-colors">
            <ArrowLeft size={16} />
          </button>
          <span className="text-sm font-semibold text-wiki-charcoal">{isEditing ? 'Editar artigo' : 'Novo artigo'}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-wiki"
            title="Importar artigo de um arquivo .json (textos, linhas e colunas — sem imagens/áudio)">
            <Upload size={14} /> Importar
          </button>
          <button type="button" onClick={handleExport} className="btn-wiki"
            title="Exportar este artigo como arquivo .json (sem imagens/áudio)">
            <Download size={14} /> Exportar
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-primary text-sm py-1.5">
            {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
        <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden"
          onChange={handleImportFile} />
      </div>

      <div className="p-5 max-w-4xl space-y-6">

        {/* Categoria */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Categoria</label>
          <div className="flex gap-2 flex-wrap items-center">
            {categories.map(cat => (
              <button key={cat.id} type="button" onClick={() => setCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-sm border transition-all ${
                  category === cat.id
                    ? 'bg-wiki-navy/10 border-wiki-navy/30 text-wiki-navy font-semibold'
                    : 'border-wiki-border text-wiki-text-muted hover:border-wiki-navy/30 hover:text-wiki-navy'
                }`}>
                <CategoryIcon name={cat.icon} size={14} /> {cat.label}
              </button>
            ))}
            <button type="button" onClick={() => setShowCatModal(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded text-sm border border-dashed border-wiki-border text-wiki-text-muted hover:border-wiki-teal hover:text-wiki-teal transition-all">
              <Plus size={12} /> Nova categoria
            </button>
          </div>
        </div>

        {/* Universo */}
        <UniverseSelector
          value={universe}
          onChange={setUniverse}
        />

        {/* Título */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Título *</label>
          <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Nome do artigo..."
            className="w-full border border-wiki-border bg-white px-3 py-2.5 text-xl font-bold text-wiki-charcoal placeholder-wiki-silver focus:outline-none focus:border-wiki-navy font-sans" />
        </div>

        {/* Código da menção */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">
            Código da menção <span className="normal-case font-normal">(único no wiki — dois artigos podem ter o mesmo título)</span>
          </label>
          <div className="flex gap-2">
            <input type="text" value={code}
              onChange={e => { setCodeTouched(true); setCode(e.target.value) }}
              onBlur={() => setCode(c => slugifyCode(c))}
              placeholder="gerado a partir do título"
              className="flex-1 border border-wiki-border bg-white px-3 py-2.5 text-sm font-mono text-wiki-charcoal placeholder-wiki-silver focus:outline-none focus:border-wiki-navy" />
            <button type="button" onClick={copyMention} className="btn-wiki"
              title="Copiar a menção [[código]] pronta pra colar em outro artigo">
              {codeCopied ? <Check size={14} className="text-wiki-teal" /> : <Copy size={14} />}
              {codeCopied ? 'Copiado!' : 'Copiar menção'}
            </button>
          </div>
          <p className="text-xs mt-1.5 text-wiki-text-muted">
            Mencione este artigo em qualquer outro escrevendo{' '}
            <code className="font-mono bg-wiki-bg-sidebar px-1 py-0.5 rounded border border-wiki-border">[[{code || 'código'}]]</code>
            {' '}— ou use o botão <AtSign size={11} className="inline" /> na barra do conteúdo.
          </p>
          {codeConflict && (
            <p className="text-xs mt-1.5 text-wiki-red">
              ⚠ Este código já é usado pelo artigo “{codeConflict.title}” — troque antes de salvar.
            </p>
          )}
        </div>

        {/* Resumo */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Resumo</label>
          <textarea value={summary} onChange={e => setSummary(e.target.value)} placeholder="Uma frase descrevendo este artigo..." rows={2}
            className="w-full border border-wiki-border bg-white px-3 py-2 text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy resize-none text-sm" />
        </div>

        {/* Tags */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">
            Tags <span className="normal-case font-normal text-wiki-text-muted">(separadas por vírgula)</span>
          </label>
          <input type="text" value={tags} onChange={e => setTags(e.target.value)} placeholder="ex: protagonista, história 1..."
            className="w-full border border-wiki-border bg-white px-3 py-2 text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy text-sm font-mono" />
        </div>

        {/* Infobox */}
        <InfoboxEditor
          rows={infobox}
          onChange={setInfobox}
          images={infoboxImages}
          onImagesChange={setInfoboxImages}
          audio={infoboxAudio}
          onAudioChange={setInfoboxAudio}
        />

        {/* Listas detalhadas */}
        <RichListEditor lists={richLists} onChange={setRichLists} />

        {/* Editor */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Conteúdo</label>
          <div className="border border-wiki-border bg-white">
            <div className="flex items-center gap-0.5 p-2 border-b border-wiki-border flex-wrap bg-wiki-bg-sidebar">
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleBold().run()} active={editor?.isActive('bold')} title="Negrito"><Bold size={14} /></ToolbarBtn>
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleItalic().run()} active={editor?.isActive('italic')} title="Itálico"><Italic size={14} /></ToolbarBtn>
              <div className="w-px h-4 bg-wiki-border mx-0.5" />
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} active={editor?.isActive('heading', { level: 2 })} title="H2"><Heading2 size={14} /></ToolbarBtn>
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} active={editor?.isActive('heading', { level: 3 })} title="H3"><Heading3 size={14} /></ToolbarBtn>
              <div className="w-px h-4 bg-wiki-border mx-0.5" />
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleBulletList().run()} active={editor?.isActive('bulletList')} title="Lista"><List size={14} /></ToolbarBtn>
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleOrderedList().run()} active={editor?.isActive('orderedList')} title="Lista numerada"><ListOrdered size={14} /></ToolbarBtn>
              <ToolbarBtn onClick={() => editor?.chain().focus().toggleBlockquote().run()} active={editor?.isActive('blockquote')} title="Citação"><Quote size={14} /></ToolbarBtn>
              <ToolbarBtn onClick={() => editor?.chain().focus().setHorizontalRule().run()} title="Separador"><Minus size={14} /></ToolbarBtn>
              <div className="w-px h-4 bg-wiki-border mx-0.5" />
              <div className="relative">
                <ToolbarBtn onClick={() => setShowMention(v => !v)} active={showMention} title="Mencionar outro artigo">
                  <AtSign size={14} />
                </ToolbarBtn>
                {showMention && (
                  <div className="absolute z-20 left-0 top-full mt-1 w-80 bg-white border border-wiki-border shadow-lg rounded">
                    <input
                      type="text" autoFocus value={mentionQuery}
                      onChange={e => setMentionQuery(e.target.value)}
                      placeholder="Buscar artigo ou código..."
                      className="w-full px-3 py-2 text-sm border-b border-wiki-border outline-none focus:border-wiki-navy placeholder-wiki-silver" />
                    <div className="max-h-56 overflow-y-auto">
                      {mentionList.map(a => (
                        <button key={a.id} type="button" onClick={() => insertMention(a)}
                          className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-wiki-bg-sidebar transition-colors">
                          <span className="text-sm text-wiki-charcoal truncate">{a.title}</span>
                          <span className={`text-xs font-mono shrink-0 ${a.code ? 'text-wiki-text-muted' : 'text-wiki-red/70'}`}>
                            {a.code || 'sem código'}
                          </span>
                        </button>
                      ))}
                      {!mentionList.length && (
                        <p className="px-3 py-3 text-xs text-wiki-text-muted italic">Nenhum artigo encontrado.</p>
                      )}
                    </div>
                    {missingCodeCount > 0 && (
                      <button type="button" onClick={backfillCodes}
                        className="w-full px-3 py-2 text-xs text-left text-wiki-teal hover:bg-wiki-bg-sidebar border-t border-wiki-border transition-colors">
                        Gerar códigos para {missingCodeCount} artigo(s) sem código
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 min-h-64">
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button onClick={handleSave} disabled={saving} className="btn-primary">
            {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Salvando...' : 'Salvar artigo'}
          </button>
        </div>
      </div>
    </div>
  )
}

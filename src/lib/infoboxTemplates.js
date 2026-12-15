// ─── Modelos de infobox por tipo de artigo ──────────────────────────────────
// Cada modelo é uma lista de linhas no mesmo formato do InfoboxEditor.
// Aplicar um modelo ACRESCENTA as linhas que ainda não existem (mesmo rótulo),
// sem apagar o que o admin já preencheu.

const section = label => ({ type: 'section', label, value: '' })
const row = (label, value = '') => ({ type: 'normal', label, value })
const sub = (label, value = '') => ({ type: 'sub', label, value })

const PERSONAGEM = {
  label: 'Personagem',
  rows: [
    section('Informação biográfica'),
    row('Nome completo'),
    row('Nascimento'),
    row('Morte'),
    row('Origem'),
    row('Idade'),
    section('Afiliação'),
    row('Casa / Família'),
    row('Título'),
    row('Ocupação'),
    row('Afiliações'),
    section('Aparência'),
    row('Espécie'),
    row('Altura'),
    row('Olhos'),
    row('Cabelo'),
  ],
}

export const INFOBOX_TEMPLATES = {
  personagens: PERSONAGEM,
  'personagens-historicos': PERSONAGEM,

  'reinos-e-nacoes': {
    label: 'Reino / Nação',
    rows: [
      section('Dados gerais'),
      row('Capital'),
      row('Governo'),
      row('Governante'),
      row('Fundação'),
      row('População'),
      row('Idioma oficial'),
      row('Moeda'),
      row('Religião'),
      section('Território'),
      row('Região'),
      row('Fronteiras'),
      row('Principais cidades'),
    ],
  },

  'cidades-e-vilas': {
    label: 'Cidade / Vila',
    rows: [
      section('Dados gerais'),
      row('País / Reino'),
      row('Região'),
      row('Fundação'),
      row('População'),
      row('Governante'),
      row('Idioma'),
      row('Moeda'),
      section('Estrutura'),
      row('Distritos'),
      row('Pontos notáveis'),
    ],
  },

  'guerras-e-conflitos': {
    label: 'Guerra / Conflito',
    rows: [
      section('Conflito'),
      row('Data'),
      row('Local'),
      row('Causa'),
      section('Beligerantes'),
      row('Lado A'),
      row('Lado B'),
      row('Comandantes'),
      section('Resultado'),
      row('Resultado'),
      row('Baixas'),
      row('Consequências'),
    ],
  },

  criaturas: {
    label: 'Criatura',
    rows: [
      section('Classificação'),
      row('Classificação'),
      row('Habitat'),
      row('Dieta'),
      row('Tamanho'),
      row('Perigo'),
      section('Habilidades'),
      row('Habilidades'),
      row('Fraquezas'),
    ],
  },

  magia: {
    label: 'Magia',
    rows: [
      section('Dados'),
      row('Tipo'),
      row('Elemento'),
      row('Origem'),
      row('Usuários'),
      section('Funcionamento'),
      row('Custo'),
      row('Alcance'),
      row('Efeitos'),
      row('Limitações'),
    ],
  },

  runas: {
    label: 'Runa',
    rows: [
      section('Dados'),
      row('Símbolo'),
      row('Origem'),
      row('Elemento'),
      row('Poder'),
      section('Uso'),
      row('Como ativar'),
      row('Efeitos'),
      row('Riscos'),
    ],
  },

  organizacoes: {
    label: 'Organização',
    rows: [
      section('Dados gerais'),
      row('Tipo'),
      row('Fundação'),
      row('Sede'),
      row('Líder'),
      row('Membros'),
      section('Atuação'),
      row('Objetivo'),
      row('Área de atuação'),
      row('Aliados'),
      row('Inimigos'),
    ],
  },

  'armas-e-equipamentos': {
    label: 'Arma / Equipamento',
    rows: [
      section('Dados'),
      row('Tipo'),
      row('Origem'),
      row('Material'),
      row('Portador'),
      row('Poder'),
      section('História'),
      row('Criador'),
      row('História'),
    ],
  },

  religiao: {
    label: 'Religião',
    rows: [
      section('Dados gerais'),
      row('Tipo'),
      row('Deidade(s)'),
      row('Fundador'),
      row('Livro sagrado'),
      row('Templos'),
      row('Seguidores'),
      section('Crenças'),
      row('Dogmas'),
      row('Rituais'),
    ],
  },

  eventos: {
    label: 'Evento',
    rows: [
      section('Evento'),
      row('Data'),
      row('Local'),
      row('Participantes'),
      row('Resultado'),
      section('Detalhes'),
      row('Causa'),
      row('Consequências'),
    ],
  },

  'familias-e-dinastias': {
    label: 'Família / Dinastia',
    rows: [
      section('Dados gerais'),
      row('Fundador'),
      row('Origem'),
      row('Sede'),
      row('Títulos'),
      row('Período'),
      section('Membros'),
      row('Membros notáveis'),
      row('Aliados'),
      row('Rivais'),
    ],
  },

  'povos-e-racas': {
    label: 'Povo / Raça',
    rows: [
      section('Dados gerais'),
      row('Origem'),
      row('Região'),
      row('Idioma'),
      row('Expectativa de vida'),
      section('Cultura'),
      row('Aparência'),
      row('Cultura'),
      row('Sociedade'),
    ],
  },

  'objetos-e-artefatos': {
    label: 'Objeto / Artefato',
    rows: [
      section('Dados'),
      row('Tipo'),
      row('Origem'),
      row('Material'),
      row('Criador'),
      row('Poder'),
      section('História'),
      row('História'),
      row('Localização atual'),
    ],
  },
}

export function getInfoboxTemplate(category) {
  return INFOBOX_TEMPLATES[category] || null
}

// Acrescenta as linhas do modelo que ainda não existem (comparação pelo
// rótulo, sem diferenciar maiúsculas/minúsculas).
export function applyInfoboxTemplate(rows, template) {
  if (!template?.rows?.length) return rows || []
  const existing = new Set(
    (rows || [])
      .map(r => String(r?.label || '').trim().toLowerCase())
      .filter(Boolean)
  )
  const additions = template.rows.filter(r => {
    const key = String(r.label || '').trim().toLowerCase()
    if (!key) return false
    if (existing.has(key)) return false
    existing.add(key)
    return true
  })
  return [...(rows || []), ...additions]
}

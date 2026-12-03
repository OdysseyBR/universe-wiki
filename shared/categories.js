// ─── Categorias padrão (fonte única de verdade) ──────────────────────────────
// Este módulo é PURO (sem React, sem Firebase, sem Node APIs) para poder ser
// importado tanto pelo cliente (Vite) quanto pelas funções do Vercel em /api
// e pelos scripts de build. O campo `icon` guarda uma CHAVE de ícone mapeada
// em src/lib/categoryIcons.jsx para um componente lucide.

export const DEFAULT_CATEGORIES = [
  { id: 'universo',   label: 'Universo',                          icon: 'orbit' },
  { id: 'geografia',  label: 'Geografia',                         icon: 'globe' },
  { id: 'reinos-e-nacoes', label: 'Reinos e Nações',              icon: 'flag' },
  { id: 'cidades-e-vilas', label: 'Cidades e Vilas',              icon: 'building-2' },
  { id: 'locais',     label: 'Locais',                            icon: 'map-pin' },
  { id: 'personagens', label: 'Personagens',                      icon: 'users' },
  { id: 'familias-e-dinastias', label: 'Famílias e Dinastias',    icon: 'crown' },
  { id: 'povos-e-racas', label: 'Povos e Raças',                  icon: 'users-round' },
  { id: 'criaturas',  label: 'Criaturas',                         icon: 'paw-print' },
  { id: 'historia',   label: 'História',                          icon: 'scroll' },
  { id: 'cronologia', label: 'Cronologia',                        icon: 'hourglass' },
  { id: 'guerras-e-conflitos', label: 'Guerras e Conflitos',      icon: 'swords' },
  { id: 'politica-e-governo', label: 'Política e Governo',        icon: 'landmark' },
  { id: 'organizacoes', label: 'Organizações',                    icon: 'briefcase' },
  { id: 'religiao',   label: 'Religião',                          icon: 'church' },
  { id: 'magia',      label: 'Magia',                             icon: 'wand' },
  { id: 'runas',      label: 'Runas',                             icon: 'hash' },
  { id: 'idiomas',    label: 'Idiomas',                           icon: 'languages' },
  { id: 'cultura-e-sociedade', label: 'Cultura e Sociedade',      icon: 'palette' },
  { id: 'economia-e-comercio', label: 'Economia e Comércio',      icon: 'banknote' },
  { id: 'militar',    label: 'Militar',                           icon: 'shield' },
  { id: 'armas-e-equipamentos', label: 'Armas e Equipamentos',    icon: 'sword' },
  { id: 'objetos-e-artefatos', label: 'Objetos e Artefatos',      icon: 'gem' },
  { id: 'arquitetura-e-construcoes', label: 'Arquitetura e Construções', icon: 'pencil-ruler' },
  { id: 'flora-e-fauna', label: 'Flora e Fauna',                  icon: 'leaf' },
  { id: 'recursos-naturais', label: 'Recursos Naturais',          icon: 'mountain' },
  { id: 'educacao-e-conhecimento', label: 'Educação e Conhecimento', icon: 'graduation-cap' },
  { id: 'personagens-historicos', label: 'Personagens Históricos', icon: 'feather' },
  { id: 'eventos',    label: 'Eventos',                           icon: 'calendar' },
  { id: 'transportes-e-viagens', label: 'Transportes e Viagens',  icon: 'compass' },
  { id: 'leis-e-justica', label: 'Leis e Justiça',                icon: 'gavel' },
  { id: 'diplomacia-e-relacoes-internacionais', label: 'Diplomacia e Relações Internacionais', icon: 'handshake' },
  { id: 'profissoes-e-ocupacoes', label: 'Profissões e Ocupações', icon: 'hard-hat' },
  { id: 'alimentacao-e-culinaria', label: 'Alimentação e Culinária', icon: 'utensils' },
  { id: 'vestuario-e-moda', label: 'Vestuário e Moda',            icon: 'shirt' },
  { id: 'geologia-e-clima', label: 'Geologia e Clima',            icon: 'cloud' },
  { id: 'misterios-e-lendas', label: 'Mistérios e Lendas',        icon: 'eye' },
  { id: 'livros-e-obras', label: 'Livros e Obras',                icon: 'book-open' },
  { id: 'conceitos-e-terminologia', label: 'Conceitos e Terminologia', icon: 'lightbulb' },
  { id: 'tecnologia-e-invencoes', label: 'Tecnologia e Invenções', icon: 'cpu' },
]

// Slug de categoria em minúsculas, sem acentos e com hífens
// ("Alimentação e Culinária" → "alimentacao-e-culinaria").
export function slugifyCategory(label) {
  return label
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

// Mescla as categorias padrão com as salvas no Firestore: um documento com o
// mesmo id de uma padrão vira override dela; os demais entram como custom.
export function mergeCategories(saved = []) {
  const defaults = DEFAULT_CATEGORIES.map(d => {
    const override = saved.find(s => s.id === d.id)
    return override ? { ...d, ...override, id: d.id } : d
  })
  const custom = saved.filter(s => !DEFAULT_CATEGORIES.some(d => d.id === s.id))
  return [...defaults, ...custom]
}

import {
  Users, BookOpen, Globe, Building2, Map, MapPin, Flag, Landmark,
  Briefcase, Cog, Settings, Factory, Castle, Scroll, Swords, Shield,
  Crown, Mountain, Waves, Flame, Snowflake, Zap, Moon, Sun, Star,
  Anchor, Feather, Compass, Home, Banknote, Gavel, Scale, Train,
  Plane, Ship, Rocket, Palette, Music, Trophy, Target, Lightbulb,
  Key, Radio, Coins, TrendingUp, FlaskConical, Atom, Gem, Hammer,
  Library, TreePine, Crosshair, Eye,
  Orbit, UsersRound, PawPrint, Hourglass, Church, Wand, Hash,
  Languages, Sword, Leaf, GraduationCap, Calendar, Handshake,
  HardHat, Utensils, Shirt, Cloud, Cpu, PencilRuler,
} from 'lucide-react'

// Registro de ícones: chave (string, salva no Firestore) → componente lucide.
export const ICONS = {
  'users': Users,
  'book-open': BookOpen,
  'globe': Globe,
  'building-2': Building2,
  'building': Building2,
  'map': Map,
  'map-pin': MapPin,
  'flag': Flag,
  'landmark': Landmark,
  'briefcase': Briefcase,
  'cog': Cog,
  'settings': Settings,
  'factory': Factory,
  'castle': Castle,
  'scroll': Scroll,
  'swords': Swords,
  'shield': Shield,
  'crown': Crown,
  'mountain': Mountain,
  'waves': Waves,
  'flame': Flame,
  'snowflake': Snowflake,
  'zap': Zap,
  'moon': Moon,
  'sun': Sun,
  'star': Star,
  'anchor': Anchor,
  'feather': Feather,
  'compass': Compass,
  'home': Home,
  'banknote': Banknote,
  'gavel': Gavel,
  'scale': Scale,
  'train': Train,
  'plane': Plane,
  'ship': Ship,
  'rocket': Rocket,
  'palette': Palette,
  'music': Music,
  'trophy': Trophy,
  'target': Target,
  'lightbulb': Lightbulb,
  'key': Key,
  'radio': Radio,
  'coins': Coins,
  'trending-up': TrendingUp,
  'flask': FlaskConical,
  'atom': Atom,
  'gem': Gem,
  'hammer': Hammer,
  'library': Library,
  'tree': TreePine,
  'crosshair': Crosshair,
  'eye': Eye,
  // ── Novos (lista de 40 categorias) ──
  'orbit': Orbit,
  'users-round': UsersRound,
  'paw-print': PawPrint,
  'hourglass': Hourglass,
  'church': Church,
  'wand': Wand,
  'hash': Hash,
  'languages': Languages,
  'sword': Sword,
  'leaf': Leaf,
  'graduation-cap': GraduationCap,
  'calendar': Calendar,
  'handshake': Handshake,
  'hard-hat': HardHat,
  'utensils': Utensils,
  'shirt': Shirt,
  'cloud': Cloud,
  'cpu': Cpu,
  'pencil-ruler': PencilRuler,
}

// Opções exibidas no seletor de ícones (ManageCategories / CategoryModal).
export const ICON_OPTIONS = [
  'users', 'users-round', 'book-open', 'globe', 'orbit', 'building-2', 'map',
  'map-pin', 'flag', 'landmark', 'crown', 'paw-print', 'scroll', 'hourglass',
  'swords', 'sword', 'shield', 'church', 'wand', 'hash', 'languages',
  'palette', 'banknote', 'coins', 'gem', 'pencil-ruler', 'leaf', 'tree',
  'mountain', 'graduation-cap', 'feather', 'calendar', 'compass', 'gavel',
  'scale', 'handshake', 'hard-hat', 'briefcase', 'utensils', 'shirt',
  'cloud', 'eye', 'lightbulb', 'cpu', 'rocket', 'cog', 'factory', 'castle',
  'flame', 'snowflake', 'zap', 'moon', 'sun', 'star', 'anchor', 'home',
  'train', 'plane', 'ship', 'music', 'trophy', 'target', 'key', 'radio',
  'trending-up', 'flask', 'atom', 'hammer', 'library', 'crosshair',
]

// Renderiza o ícone de uma categoria. Aceita tanto a chave nova (lucide)
// quanto um emoji antigo salvo no Firestore (fallback), garantindo
// compatibilidade com dados já existentes.
export function CategoryIcon({ name, size = 14, className = '' }) {
  const Icon = ICONS[name]
  if (Icon) {
    return <Icon size={size} className={className} />
  }
  // Fallback: valor não mapeado (ex: emoji antigo de categoria customizada).
  return (
    <span className={className} style={{ fontSize: size, lineHeight: 1 }}>
      {name || '📄'}
    </span>
  )
}

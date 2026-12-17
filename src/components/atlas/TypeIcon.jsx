import {
  MapPin, Globe2, Crown, Building2, Home, Castle, Trees, Mountain, Waves,
  Palmtree, Landmark,
} from 'lucide-react'
import { getPlaceType } from '../../../shared/geo'

const ICONS = { Globe2, Crown, Building2, Home, Castle, Trees, Mountain, Waves, Palmtree, Landmark, MapPin }

// Ícone do tipo de pino (chave definida em shared/geo.js).
export default function TypeIcon({ type, size = 14, className = '' }) {
  const Icon = ICONS[getPlaceType(type)?.icon] || MapPin
  return <Icon size={size} className={className} />
}

import { useEffect, useRef } from 'react'
import { Layers, X } from 'lucide-react'
import {
  LAYER_OPACITY_MAX, LAYER_OPACITY_MIN,
  formatLayerOpacity, resolveLayerOpacity,
} from '../../../shared/atlasLayers'

// Controle flutuante das camadas do globo. O pai posiciona o botão no canto
// inferior direito (acima dos controles de zoom); o popover abre para a
// esquerda e para cima. O estado de aberto/fechado fica no pai para o `Esc`
// fechar primeiro o popover e só depois desmarcar o lugar selecionado.
export default function LayersControl({
  layers = [],
  activeIds,
  opacities,
  open = false,
  onOpenChange,
  onToggle,
  onOpacityChange,
  onDisableAll,
}) {
  const rootRef = useRef(null)
  const activeCount = layers.filter(layer => activeIds?.has(layer.id)).length

  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) onOpenChange(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, onOpenChange])

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label="Camadas do mapa"
        aria-expanded={open}
        aria-controls="atlas-layers-popover"
        title="Camadas do mapa"
        className={`relative flex h-10 w-10 items-center justify-center rounded-lg border shadow-lg transition-colors ${open ? 'border-wiki-teal/60 bg-wiki-teal/15 text-wiki-teal' : 'border-white/10 bg-[#08111b]/90 text-white/70 hover:bg-white/10 hover:text-white'}`}
      >
        <Layers size={16} />
        {activeCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-wiki-teal px-1 text-center text-[9px] font-bold leading-4 text-white shadow">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="atlas-layers-popover"
          role="dialog"
          aria-label="Camadas do mapa"
          className="absolute bottom-0 right-[calc(100%+0.5rem)] flex max-h-[min(60vh,420px)] w-64 max-w-[calc(100vw-4.5rem)] flex-col overflow-hidden rounded-lg border border-white/10 bg-[#08111b]/95 shadow-2xl backdrop-blur"
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            <Layers size={13} className="flex-shrink-0 text-wiki-gold" />
            <span className="flex-1 text-[11px] font-semibold uppercase tracking-wider text-white/60">Camadas</span>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onDisableAll}
                className="text-[10px] font-semibold text-wiki-teal hover:underline"
              >
                Desligar todas
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded p-0.5 text-white/40 hover:bg-white/10 hover:text-white"
              aria-label="Fechar camadas"
            >
              <X size={12} />
            </button>
          </div>

          <ul className="min-h-0 flex-1 overflow-y-auto">
            {layers.map(layer => {
              const active = !!activeIds?.has(layer.id)
              const opacity = resolveLayerOpacity(layer, opacities?.get(layer.id))
              const percent = Math.round(opacity * 100)
              return (
                <li key={layer.id} className="border-t border-white/5 first:border-t-0">
                  <div className="flex items-start gap-2 px-2.5 py-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-label={`${active ? 'Desativar' : 'Ativar'} camada ${layer.name}`}
                      onClick={() => onToggle(layer.id)}
                      className="mt-0.5 flex-shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-wiki-teal"
                    >
                      <span className={`relative flex h-4 w-7 items-center rounded-full transition-colors ${active ? 'bg-wiki-teal' : 'bg-white/15'}`}>
                        <span className={`h-3 w-3 rounded-full bg-white shadow transition-transform ${active ? 'translate-x-3' : 'translate-x-0.5'}`} />
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggle(layer.id)}
                        className="block w-full text-left"
                      >
                        <span className={`block truncate text-xs font-semibold ${active ? 'text-white' : 'text-white/60'}`}>{layer.name}</span>
                        {layer.description && (
                          <span className="mt-0.5 block text-[10px] leading-snug text-white/40">{layer.description}</span>
                        )}
                      </button>

                      {active && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <input
                            type="range"
                            min={Math.round(LAYER_OPACITY_MIN * 100)}
                            max={Math.round(LAYER_OPACITY_MAX * 100)}
                            step="1"
                            value={percent}
                            onChange={event => onOpacityChange(layer.id, Number(event.target.value))}
                            aria-label={`Opacidade da camada ${layer.name}`}
                            title={`Opacidade: ${formatLayerOpacity(opacity)}`}
                            className="h-1 min-w-0 flex-1 accent-wiki-teal"
                          />
                          <span className="w-8 flex-shrink-0 text-right text-[10px] tabular-nums text-white/50">{percent}%</span>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

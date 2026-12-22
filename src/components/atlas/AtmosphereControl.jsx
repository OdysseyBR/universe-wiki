import { useEffect, useRef } from 'react'
import { CloudSun, X, Pause, Play, Loader2, AlertTriangle } from 'lucide-react'
import { formatSimulatedTime } from '../../../shared/atlasClimate'
import { ATLAS_CLIMATE_SPEEDS } from '../../lib/atlasClimateRuntime'

// Controle flutuante da atmosfera simulada (nuvens, chuva, mapa de clima e
// setas de vento). Segue o visual de LayersControl: botão no canto inferior
// direito (acima dos controles de zoom), popover para a esquerda e para cima.
// O estado de aberto/fechado fica no pai para o `Esc` fechar primeiro os
// popovers e só depois o card do lugar. Só um popover fica aberto por vez.
//
// `status`:
//   'loading' — worker carregando os assets de clima;
//   'ready'   — simulação rodando (controles ativos);
//   'error'   — clima indisponível (controles travados com aviso).
export default function AtmosphereControl({
  open = false,
  onOpenChange,
  status = 'loading',
  options = {},
  paused = false,
  speed = 1,
  simDays = 0,
  onToggleOption,
  onTogglePaused,
  onSpeedChange,
}) {
  const rootRef = useRef(null)
  const ready = status === 'ready'
  const errored = status === 'error'
  const activeCount = ['clouds', 'overlay', 'wind'].filter(key => options[key]).length

  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) onOpenChange(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, onOpenChange])

  const rows = [
    {
      key: 'clouds',
      name: 'Nuvens e chuva',
      description: 'Nuvens baixas e altas com chuva da simulação em tempo real',
    },
    {
      key: 'overlay',
      name: 'Mapa de clima',
      description: 'Chuva acumulada e aridez da climatologia (equilíbrio)',
    },
    {
      key: 'wind',
      name: 'Setas de vento',
      description: 'Direção e força do vento sobre o globo',
    },
  ]

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label="Atmosfera e clima simulado"
        aria-expanded={open}
        aria-controls="atlas-atmosphere-popover"
        title="Atmosfera e clima simulado"
        className={`relative flex h-10 w-10 items-center justify-center rounded-lg border shadow-lg transition-colors ${open ? 'border-wiki-teal/60 bg-wiki-teal/15 text-wiki-teal' : 'border-white/10 bg-[#08111b]/90 text-white/70 hover:bg-white/10 hover:text-white'}`}
      >
        <CloudSun size={16} />
        {ready && (
          <span
            className={`absolute -right-1 -top-1 h-2 w-2 rounded-full shadow ${activeCount > 0 ? 'bg-wiki-teal' : 'bg-white/35'}`}
            aria-hidden="true"
          />
        )}
        {errored && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-400 shadow" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          id="atlas-atmosphere-popover"
          role="dialog"
          aria-label="Atmosfera e clima simulado"
          className="absolute bottom-0 right-[calc(100%+0.5rem)] flex max-h-[min(60vh,420px)] w-64 max-w-[calc(100vw-4.5rem)] flex-col overflow-hidden rounded-lg border border-white/10 bg-[#08111b]/95 shadow-2xl backdrop-blur"
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            <CloudSun size={13} className="flex-shrink-0 text-wiki-gold" />
            <span className="flex-1 text-[11px] font-semibold uppercase tracking-wider text-white/60">Atmosfera</span>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded p-0.5 text-white/40 hover:bg-white/10 hover:text-white"
              aria-label="Fechar atmosfera"
            >
              <X size={12} />
            </button>
          </div>

          {status === 'loading' && (
            <div className="flex items-center gap-2 px-3 py-3 text-[11px] text-white/55">
              <Loader2 size={13} className="animate-spin text-wiki-teal" />
              Carregando a simulação de clima...
            </div>
          )}

          {errored && (
            <div className="flex items-start gap-2 px-3 py-3 text-[11px] leading-snug text-white/60">
              <AlertTriangle size={13} className="mt-0.5 flex-shrink-0 text-amber-400" />
              <span>Clima simulado indisponível. O mapa continua normalmente, sem nuvens, chuva e vento.</span>
            </div>
          )}

          {ready && (
            <>
              <ul className="min-h-0 flex-1 overflow-y-auto">
                {rows.map(row => {
                  const active = !!options[row.key]
                  return (
                    <li key={row.key} className="border-t border-white/5 first:border-t-0">
                      <div className="flex items-start gap-2 px-2.5 py-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={active}
                          aria-label={`${active ? 'Desativar' : 'Ativar'} ${row.name}`}
                          onClick={() => onToggleOption(row.key)}
                          className="mt-0.5 flex-shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-wiki-teal"
                        >
                          <span className={`relative flex h-4 w-7 items-center rounded-full transition-colors ${active ? 'bg-wiki-teal' : 'bg-white/15'}`}>
                            <span className={`h-3 w-3 rounded-full bg-white shadow transition-transform ${active ? 'translate-x-3' : 'translate-x-0.5'}`} />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleOption(row.key)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className={`block truncate text-xs font-semibold ${active ? 'text-white' : 'text-white/60'}`}>{row.name}</span>
                          <span className="mt-0.5 block text-[10px] leading-snug text-white/40">{row.description}</span>
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>

              <div className="border-t border-white/10 px-2.5 py-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onTogglePaused}
                    aria-label={paused ? 'Retomar a simulação' : 'Pausar a simulação'}
                    title={paused ? 'Retomar' : 'Pausar'}
                    className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded border transition-colors ${paused ? 'border-wiki-teal/60 bg-wiki-teal/20 text-white' : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'}`}
                  >
                    {paused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                  <div className="flex flex-1 overflow-hidden rounded border border-white/15">
                    {ATLAS_CLIMATE_SPEEDS.map(value => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => onSpeedChange(value)}
                        aria-pressed={speed === value}
                        aria-label={`Velocidade ${value}×`}
                        className={`flex-1 py-1 text-[10px] font-bold transition-colors ${speed === value ? 'bg-wiki-teal/25 text-white' : 'text-white/50 hover:bg-white/10 hover:text-white/80'}`}
                      >
                        {value}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between text-[10px]">
                  <span className="uppercase tracking-wider text-white/40">Tempo simulado</span>
                  <span className="font-semibold tabular-nums text-white/80">{formatSimulatedTime(simDays)}</span>
                </div>
                <p className="mt-1 text-[9px] leading-snug text-white/35">
                  1× = 1 hora simulada por segundo. Simulação física reduzida (2,5D), não uma previsão.
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Bell, Copy, Menu, Minus, Settings, Square, X } from 'lucide-react'
import SearchBar from './SearchBar'

export default function Topbar({ onMenu, search, setSearch }) {
  const [isMaximized, setIsMaximized] = useState(false)
  const desktop = typeof window !== 'undefined' ? window.xMenuDesktop : null

  useEffect(() => {
    if (!desktop) {
      return undefined
    }

    desktop.isMaximized().then(setIsMaximized)
    return desktop.onMaximizedChanged(setIsMaximized)
  }, [desktop])

  return (
    <header className="app-drag sticky top-0 z-30 flex h-[76px] items-center gap-3 border-b border-white/[.07] bg-[#0a0a0f]/80 px-4 backdrop-blur-xl lg:px-8">
      <button type="button" onClick={onMenu} className="app-no-drag flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 lg:hidden"><Menu size={20} /></button>
      <div className="app-no-drag w-full max-w-xl"><SearchBar value={search} onChange={setSearch} placeholder="Mod, kategori veya sürüm ara..." /></div>
      <div className="app-no-drag ml-auto flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-400 sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.8)]" /> Bağlı
        </div>
        <button type="button" aria-label="Bildirimler" className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-400">
          <Bell size={18} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-pink-500" />
        </button>
        <button type="button" aria-label="Ayarlar" className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-400 sm:flex"><Settings size={18} /></button>
      </div>
      {desktop && (
        <div className="app-no-drag flex h-[76px] items-center">
          <button type="button" aria-label="Küçült" onClick={() => desktop.windowControl('minimize')} className="flex h-10 w-11 items-center justify-center text-slate-400 transition hover:bg-white/10 hover:text-white"><Minus size={17} /></button>
          <button type="button" aria-label={isMaximized ? 'Pencereyi küçült' : 'Pencereyi büyüt'} onClick={() => desktop.windowControl('toggle-maximize')} className="flex h-10 w-11 items-center justify-center text-slate-400 transition hover:bg-white/10 hover:text-white">
            {isMaximized ? <Copy size={15} /> : <Square size={15} />}
          </button>
          <button type="button" aria-label="Kapat" onClick={() => desktop.windowControl('close')} className="flex h-10 w-11 items-center justify-center text-slate-400 transition hover:bg-red-500 hover:text-white"><X size={18} /></button>
        </div>
      )}
    </header>
  )
}

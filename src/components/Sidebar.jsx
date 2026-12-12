import { motion } from 'framer-motion'
import { BarChart3, Gamepad2, Gauge, Home, Package, Settings, Users, Zap } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const items = [
  { to: '/', label: 'Ana Sayfa', icon: Home },
  { to: '/mods', label: 'Mod Menüsü', icon: Gamepad2 },
  { to: '/fps', label: 'FPS Artırıcı', icon: Zap },
  { to: '/installed', label: 'Yüklü Modlar', icon: Package },
  { to: '/performance', label: 'Performans', icon: BarChart3 },
  { to: '/settings', label: 'Ayarlar', icon: Settings },
]

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && <button aria-label="Menüyü kapat" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col border-r border-white/10 bg-[#0b0b12]/95 px-4 py-6 backdrop-blur-xl transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-2">
          <img
            src="/Neon Morlu Metal X xMenu İkonu.png"
            alt="xMenu"
            className="h-10 w-10 rounded-xl object-cover shadow-neon"
          />
          <span className="neon-text font-display text-xl font-bold">xMenu</span>
        </div>
        <div className="glass mt-7 flex items-center gap-3 rounded-2xl p-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 ring-2 ring-purple-400/30">XB</div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">xbar1s</p>
            <span className="rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-2 py-0.5 text-[10px] font-semibold">Premium</span>
          </div>
        </div>
        <nav className="mt-7 space-y-1">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={onClose} className={({ isActive }) => `relative flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${isActive ? 'bg-white/[.07] text-white' : 'text-slate-500 hover:bg-white/[.04] hover:text-slate-300'}`}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="sidebar-active" className="absolute left-0 h-6 w-0.5 rounded-full bg-gradient-to-b from-purple-400 to-cyan-400" />}
                  <Icon size={19} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={() => window.xMenuDesktop?.launchInstaller()} className="mt-2 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-500 transition hover:bg-white/[.04] hover:text-slate-300">
          <Users size={19} /> Kurulum Araçları
        </button>
        <div className="mt-auto flex items-center justify-between px-3 text-xs text-slate-600">
          <span>Sürüm v2.1.0</span>
          <Gauge size={14} />
        </div>
      </aside>
    </>
  )
}

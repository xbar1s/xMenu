import { useState } from 'react'
import { RefreshCw, Trash2 } from 'lucide-react'
import Toggle from '../components/Toggle'

const initialMods = [
  { id: 1, name: 'FPS Boost Ultra', version: 'v2.4.1', active: true },
  { id: 2, name: 'Graphic Optimizer', version: 'v1.8.0', active: true },
  { id: 3, name: 'Düşük Gecikme', version: 'v3.1.2', active: false },
]

export default function Installed({ embedded = false }) {
  const [installed, setInstalled] = useState(initialMods)
  const toggle = (id) => setInstalled((items) => items.map((item) => item.id === id ? { ...item, active: !item.active } : item))
  const remove = (id) => setInstalled((items) => items.filter((item) => item.id !== id))

  return (
    <section>
      {!embedded && (
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-purple-300">Kütüphane</p>
          <h1 className="mt-2 font-display text-3xl font-bold">Yüklü Modlar</h1>
          <p className="mt-2 text-sm text-slate-500">Kurulu modları yönet ve güncelle.</p>
        </div>
      )}
      <div className="space-y-4">
        {installed.map((mod) => (
          <article key={mod.id} className="glass flex flex-col gap-4 rounded-2xl p-5 md:flex-row md:items-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/20 font-bold">{mod.name.charAt(0)}</div>
            <div className="flex-1">
              <h3 className="font-display font-semibold">{mod.name}</h3>
              <p className="mt-1 text-xs text-slate-500">{mod.version}</p>
            </div>
            <Toggle checked={mod.active} onChange={() => toggle(mod.id)} label={`${mod.name} durumu`} />
            <button type="button" className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-400 hover:text-white"><RefreshCw size={16} /> Güncelle</button>
            <button type="button" onClick={() => remove(mod.id)} aria-label={`${mod.name} kaldır`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-400/20 text-red-400 hover:bg-red-400/10"><Trash2 size={16} /></button>
          </article>
        ))}
        {installed.length === 0 && <div className="glass rounded-2xl p-10 text-center text-slate-500">Yüklü mod bulunmuyor.</div>}
      </div>
    </section>
  )
}

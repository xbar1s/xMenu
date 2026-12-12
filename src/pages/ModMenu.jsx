import { useMemo, useState } from 'react'
import { Grid2X2, List } from 'lucide-react'
import CategoryPill from '../components/CategoryPill'
import ModCard from '../components/ModCard'
import ModListItem from '../components/ModListItem'

const categories = ['Tümü', 'FPS', 'Grafik', 'Ses', 'Araç', 'Karakter']

export default function ModMenu({ mods, search = '', onDownload, loadingId, embedded = false }) {
  const [category, setCategory] = useState('Tümü')
  const [view, setView] = useState('grid')
  const filtered = useMemo(() => mods.filter((mod) => {
    const matchesCategory = category === 'Tümü' || mod.category === category
    const query = search.toLowerCase()
    return matchesCategory && (`${mod.name} ${mod.description} ${mod.author}`.toLowerCase().includes(query))
  }), [mods, category, search])

  return (
    <section>
      {!embedded && (
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-purple-300">Kütüphane</p>
          <h1 className="mt-2 font-display text-3xl font-bold">Mod Menüsü</h1>
          <p className="mt-2 text-sm text-slate-500">Kategori ve arama ile istediğin modu bul.</p>
        </div>
      )}
      <div className="glass flex flex-col gap-4 rounded-2xl p-4 md:flex-row md:items-center md:justify-between">
        <div className="hide-scrollbar flex gap-2 overflow-x-auto">
          {categories.map((item) => <CategoryPill key={item} active={category === item} onClick={() => setCategory(item)}>{item}</CategoryPill>)}
        </div>
        <div className="flex rounded-xl border border-white/10 p-1">
          <button type="button" aria-label="Grid görünümü" onClick={() => setView('grid')} className={`rounded-lg p-2 ${view === 'grid' ? 'bg-white/10 text-white' : 'text-slate-500'}`}><Grid2X2 size={18} /></button>
          <button type="button" aria-label="Liste görünümü" onClick={() => setView('list')} className={`rounded-lg p-2 ${view === 'list' ? 'bg-white/10 text-white' : 'text-slate-500'}`}><List size={18} /></button>
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="glass mt-6 rounded-2xl p-10 text-center text-slate-500">Eşleşen mod bulunamadı.</div>
      ) : view === 'grid' ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{filtered.map((mod) => <ModCard key={mod.id} mod={mod} onDownload={onDownload} loading={loadingId === mod.id} />)}</div>
      ) : (
        <div className="mt-6 space-y-4">{filtered.map((mod) => <ModListItem key={mod.id} mod={mod} onDownload={onDownload} loading={loadingId === mod.id} />)}</div>
      )}
    </section>
  )
}

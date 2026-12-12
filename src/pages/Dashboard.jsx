import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import Tabs from '../components/Tabs'
import FeaturedCard from '../components/FeaturedCard'
import ModCard from '../components/ModCard'
import ModMenu from './ModMenu'
import FPSBooster from './FPSBooster'
import Installed from './Installed'
import Performance from './Performance'

const tabs = ['Öne Çıkanlar', 'Mod Menüsü', 'FPS Artırıcı', 'Yüklü Modlar', 'Performans']

export default function Dashboard({ mods, search, onDownload, loadingId }) {
  const [activeTab, setActiveTab] = useState(tabs[0])
  const popular = mods.slice(0, 6)
  const featured = mods.slice(0, 3).map((mod, index) => ({ ...mod, hero: index === 0 }))

  return (
    <div>
      <div className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-purple-300">xMenu Control</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Ana Sayfa</h1>
        <p className="mt-2 text-sm text-slate-500">Modları keşfet, performansı yükselt ve kurulum araçlarını yönet.</p>
      </div>
      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />
      <AnimatePresence mode="wait">
        <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .2 }} className="pt-7">
          {activeTab === tabs[0] && (
            <>
              <div className="grid gap-5 xl:grid-cols-3">
                {featured.map((mod) => <FeaturedCard key={mod.id} featured={mod} onDownload={onDownload} loading={loadingId === mod.id} />)}
              </div>
              <div className="mt-9 flex items-center gap-3">
                <Sparkles size={20} className="text-purple-400" />
                <h2 className="font-display text-xl font-semibold">Popüler Modlar</h2>
              </div>
              <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {popular.map((mod) => <ModCard key={mod.id} mod={mod} onDownload={onDownload} loading={loadingId === mod.id} />)}
              </div>
            </>
          )}
          {activeTab === tabs[1] && <ModMenu mods={mods} search={search} onDownload={onDownload} loadingId={loadingId} embedded />}
          {activeTab === tabs[2] && <FPSBooster embedded />}
          {activeTab === tabs[3] && <Installed embedded />}
          {activeTab === tabs[4] && <Performance embedded />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

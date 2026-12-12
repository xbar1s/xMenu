import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Route, Routes, useLocation } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import Dashboard from './pages/Dashboard'
import ModMenu from './pages/ModMenu'
import FPSBooster from './pages/FPSBooster'
import Installed from './pages/Installed'
import Performance from './pages/Performance'
import Settings from './pages/Settings'
import { api } from './services/api'

export default function App() {
  const [mods, setMods] = useState([])
  const [search, setSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loadingId, setLoadingId] = useState(null)
  const location = useLocation()

  useEffect(() => {
    api.getMods().then(setMods)
  }, [])

  const onDownload = async (id) => {
    setLoadingId(id)
    await api.startDownload(id)
    setLoadingId(null)
  }

  const pageProps = { mods, search, onDownload, loadingId }

  return (
    <div className="min-h-screen text-slate-100">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="lg:pl-[240px]">
        <Topbar onMenu={() => setSidebarOpen(true)} search={search} setSearch={setSearch} />
        <main className="mx-auto max-w-[1500px] px-4 py-7 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .18 }}>
              <Routes location={location}>
                <Route path="/" element={<Dashboard {...pageProps} />} />
                <Route path="/mods" element={<ModMenu {...pageProps} />} />
                <Route path="/fps" element={<FPSBooster />} />
                <Route path="/installed" element={<Installed />} />
                <Route path="/performance" element={<Performance />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

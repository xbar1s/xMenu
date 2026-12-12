import { useState } from 'react'
import { ExternalLink, MonitorCog, Rocket } from 'lucide-react'
import Toggle from '../components/Toggle'

export default function Settings() {
  const [startup, setStartup] = useState(true)
  const [notifications, setNotifications] = useState(true)

  const launchInstaller = async () => {
    await window.xMenuDesktop?.launchInstaller()
  }

  return (
    <section>
      <div className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-purple-300">Tercihler</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Ayarlar</h1>
        <p className="mt-2 text-sm text-slate-500">xMenu masaüstü uygulamasını özelleştir.</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-3"><MonitorCog className="text-purple-400" /><h2 className="font-display text-lg font-semibold">Uygulama</h2></div>
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between gap-4"><div><p className="text-sm">Başlangıçta aç</p><p className="mt-1 text-xs text-slate-500">Windows açılışında xMenu’yu başlat.</p></div><Toggle checked={startup} onChange={setStartup} label="Başlangıçta aç" /></div>
            <div className="flex items-center justify-between gap-4"><div><p className="text-sm">Bildirimler</p><p className="mt-1 text-xs text-slate-500">İndirme ve güncelleme bildirimleri.</p></div><Toggle checked={notifications} onChange={setNotifications} label="Bildirimler" /></div>
          </div>
        </div>
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-3"><Rocket className="text-cyan-400" /><h2 className="font-display text-lg font-semibold">xMenu Kurulum Araçları</h2></div>
          <p className="mt-4 text-sm leading-6 text-slate-400">Mevcut `xMenu.cmd` kurulum menüsünü ayrı Windows penceresinde açar.</p>
          <button type="button" onClick={launchInstaller} className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 px-5 text-sm font-semibold">
            <ExternalLink size={17} /> xMenu.cmd’i Başlat
          </button>
        </div>
      </div>
    </section>
  )
}

import { useState } from 'react'
import { Cpu, Gauge, MemoryStick, Zap } from 'lucide-react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Toggle from '../components/Toggle'
import StatCard from '../components/StatCard'
import ProgressBar from '../components/ProgressBar'

const chartData = [90, 112, 108, 126, 134, 129, 142, 138, 148, 144, 151, 142].map((fps, index) => ({ time: index + 1, fps }))

export default function FPSBooster({ embedded = false }) {
  const [settings, setSettings] = useState({ texture: true, shadow: true, background: false })
  const setSetting = (key) => (value) => setSettings((current) => ({ ...current, [key]: value }))

  return (
    <section>
      {!embedded && (
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-purple-300">Performans</p>
          <h1 className="mt-2 font-display text-3xl font-bold">FPS Artırıcı</h1>
          <p className="mt-2 text-sm text-slate-500">Sistem kaynaklarını oyun için yeniden dengeler.</p>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <StatCard icon={Gauge} label="Mevcut FPS" value="142" detail="+48 FPS" accent="purple" />
        <StatCard icon={Cpu} label="CPU Kullanımı" value="%58" detail="Dengeli" accent="cyan" />
        <StatCard icon={MemoryStick} label="RAM Kullanımı" value="%64" detail="8.2 GB" accent="green" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_.8fr]">
        <div className="glass rounded-2xl p-5">
          <h2 className="font-display text-lg font-semibold">Canlı FPS Grafiği</h2>
          <div className="mt-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={{ background: '#12121a', border: '1px solid rgba(255,255,255,.1)', borderRadius: 12 }} />
                <Line type="monotone" dataKey="fps" stroke="#a855f7" strokeWidth={3} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="glass rounded-2xl p-5">
          <h2 className="font-display text-lg font-semibold">Optimizasyon</h2>
          <div className="mt-6 space-y-5">
            {[['texture', 'Doku kalitesini azalt'], ['shadow', 'Gölge optimizasyonu'], ['background', 'Arka plan işlemleri']].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-4">
                <span className="text-sm text-slate-300">{label}</span>
                <Toggle checked={settings[key]} onChange={setSetting(key)} label={label} />
              </div>
            ))}
          </div>
          <button type="button" className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-500 font-semibold shadow-neon">
            <Zap size={18} /> Optimize Et
          </button>
        </div>
      </div>
      <div className="glass mt-5 rounded-2xl p-5">
        <div className="mb-3 flex justify-between text-sm"><span className="text-slate-400">GPU yükü</span><span>72%</span></div>
        <ProgressBar value={72} color="cyan" />
      </div>
    </section>
  )
}

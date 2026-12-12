import { ArrowUpRight, Clock3, Trophy } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import StatCard from '../components/StatCard'

const data = [
  { day: 'Pzt', fps: 108 }, { day: 'Sal', fps: 116 }, { day: 'Çar', fps: 114 },
  { day: 'Per', fps: 124 }, { day: 'Cum', fps: 127 }, { day: 'Cmt', fps: 132 }, { day: 'Paz', fps: 128 },
]

export default function Performance({ embedded = false }) {
  return (
    <section>
      {!embedded && (
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-purple-300">İstatistikler</p>
          <h1 className="mt-2 font-display text-3xl font-bold">Performans</h1>
          <p className="mt-2 text-sm text-slate-500">Son 7 günün performans özeti.</p>
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-3">
        <StatCard icon={Trophy} label="Toplam Kazanılan FPS" value="+48" detail="Kurs" accent="green" />
        <StatCard icon={Clock3} label="Ortalama FPS" value="128" detail="Son 7 gün" accent="purple" />
        <StatCard icon={ArrowUpRight} label="Performans Artışı" value="%34" detail="Bu hafta" accent="cyan" />
      </div>
      <div className="glass mt-5 rounded-2xl p-5">
        <h2 className="font-display text-lg font-semibold">7 Günlük Ortalama FPS</h2>
        <div className="mt-5 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <defs><linearGradient id="fpsGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#a855f7" stopOpacity={.35} /><stop offset="95%" stopColor="#a855f7" stopOpacity={0} /></linearGradient></defs>
              <XAxis dataKey="day" stroke="#64748b" fontSize={12} />
              <YAxis stroke="#64748b" fontSize={12} />
              <Tooltip contentStyle={{ background: '#12121a', border: '1px solid rgba(255,255,255,.1)', borderRadius: 12 }} />
              <Area type="monotone" dataKey="fps" stroke="#a855f7" strokeWidth={3} fill="url(#fpsGradient)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}

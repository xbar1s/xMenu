import { motion } from 'framer-motion'
import { Gamepad2, Sparkles } from 'lucide-react'
import DownloadButton from './DownloadButton'

export default function FeaturedCard({ featured, onDownload, loading }) {
  return (
    <motion.article whileHover={{ scale: 1.02 }} className="glass relative min-h-[245px] overflow-hidden rounded-2xl p-6 shadow-neon">
      <div className="absolute inset-0 bg-gradient-to-br from-purple-500/20 via-transparent to-cyan-500/10" />
      <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-purple-500/20 blur-3xl" />
      <div className="relative flex h-full flex-col justify-between">
        <div>
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/10">
            {featured.hero ? <Sparkles /> : <Gamepad2 />}
          </div>
          <span className="text-xs font-semibold uppercase tracking-[.18em] text-purple-300">Öne çıkan</span>
          <h3 className="mt-2 font-display text-2xl font-semibold text-white">{featured.name}</h3>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">{featured.description}</p>
        </div>
        <div className="mt-6">
          <DownloadButton onClick={() => onDownload(featured.id)} loading={loading} />
        </div>
      </div>
    </motion.article>
  )
}

import { motion } from 'framer-motion'
import { BadgeCheck, Download, Star } from 'lucide-react'
import Badge from './Badge'
import DownloadButton from './DownloadButton'

export default function ModCard({ mod, onDownload, loading }) {
  return (
    <motion.article whileHover={{ scale: 1.02 }} className="glass rounded-2xl p-5 transition hover:border-purple-400/30 hover:shadow-neon">
      <div className="mb-4 flex items-start justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/20 text-lg font-bold text-white">{mod.name.charAt(0)}</div>
        <Badge tone={mod.accent === 'cyan' ? 'cyan' : mod.accent === 'pink' ? 'pink' : 'purple'}>{mod.version}</Badge>
      </div>
      <h3 className="font-display text-lg font-semibold text-white">{mod.name}</h3>
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-400">{mod.description}</p>
      <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
        <span>{mod.author}</span>
        {mod.verified && <BadgeCheck size={15} className="text-cyan-400" />}
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
        <span className="flex items-center gap-1"><Download size={13} /> {mod.downloads}</span>
        <span className="flex items-center gap-1 text-amber-300"><Star size={13} fill="currentColor" /> {mod.rating}</span>
      </div>
      <div className="mt-5">
        <DownloadButton compact onClick={() => onDownload(mod.id)} loading={loading} />
      </div>
    </motion.article>
  )
}

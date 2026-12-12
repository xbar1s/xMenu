import { motion } from 'framer-motion'

export default function StatCard({ icon: Icon, label, value, detail, accent = 'purple' }) {
  const accents = {
    purple: 'from-purple-500/20 to-pink-500/5 text-purple-300',
    cyan: 'from-cyan-400/20 to-blue-500/5 text-cyan-300',
    green: 'from-emerald-400/20 to-cyan-500/5 text-emerald-300',
  }
  return (
    <motion.div whileHover={{ y: -3 }} className="glass rounded-2xl p-5">
      <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${accents[accent]}`}>
        <Icon size={21} />
      </div>
      <p className="text-xs text-slate-500">{label}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <strong className="font-display text-2xl text-white">{value}</strong>
        {detail && <span className="text-xs text-slate-400">{detail}</span>}
      </div>
    </motion.div>
  )
}

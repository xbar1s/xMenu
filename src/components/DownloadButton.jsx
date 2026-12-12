import { motion } from 'framer-motion'
import { Download, LoaderCircle } from 'lucide-react'

export default function DownloadButton({ loading = false, onClick, compact = false }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: .97 }}
      onClick={onClick}
      disabled={loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-500 font-semibold text-white shadow-[0_0_24px_rgba(168,85,247,.18)] disabled:cursor-wait disabled:opacity-70 ${compact ? 'h-9 px-4 text-xs' : 'h-11 px-5 text-sm'}`}
    >
      {loading ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
      {loading ? 'Başlatılıyor' : 'İndir'}
    </motion.button>
  )
}

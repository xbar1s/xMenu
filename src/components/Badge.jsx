export default function Badge({ children, tone = 'purple', className = '' }) {
  const tones = {
    purple: 'bg-purple-500/15 text-purple-300 border-purple-400/20',
    cyan: 'bg-cyan-400/15 text-cyan-300 border-cyan-400/20',
    pink: 'bg-pink-500/15 text-pink-300 border-pink-400/20',
    gray: 'bg-white/5 text-slate-400 border-white/10',
  }
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}

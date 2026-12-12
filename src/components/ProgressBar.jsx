export default function ProgressBar({ value, color = 'purple' }) {
  const colors = {
    purple: 'from-purple-500 to-pink-500',
    cyan: 'from-cyan-400 to-blue-500',
    green: 'from-emerald-400 to-cyan-400',
  }
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/10">
      <div className={`h-full rounded-full bg-gradient-to-r ${colors[color]} transition-all duration-500`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

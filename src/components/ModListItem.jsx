import { BadgeCheck, CalendarDays, HardDrive } from 'lucide-react'
import Badge from './Badge'
import DownloadButton from './DownloadButton'

export default function ModListItem({ mod, onDownload, loading }) {
  return (
    <article className="glass flex flex-col gap-4 rounded-2xl p-5 md:flex-row md:items-center">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/30 to-cyan-500/20 text-xl font-bold">{mod.name.charAt(0)}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display font-semibold text-white">{mod.name}</h3>
          <Badge tone="gray">{mod.version}</Badge>
          {mod.verified && <BadgeCheck size={16} className="text-cyan-400" />}
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-slate-400">{mod.description}</p>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1"><HardDrive size={13} /> {mod.size}</span>
          <span className="flex items-center gap-1"><CalendarDays size={13} /> {mod.updated}</span>
        </div>
      </div>
      <DownloadButton compact onClick={() => onDownload(mod.id)} loading={loading} />
    </article>
  )
}

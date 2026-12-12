import { motion } from 'framer-motion'

export default function Tabs({ tabs, active, onChange }) {
  return (
    <div className="hide-scrollbar flex gap-6 overflow-x-auto border-b border-white/10">
      {tabs.map((tab) => (
        <button
          type="button"
          key={tab}
          onClick={() => onChange(tab)}
          className={`relative shrink-0 pb-4 text-sm transition ${active === tab ? 'text-white' : 'text-slate-500 hover:text-slate-300'}`}
        >
          {tab}
          {active === tab && <motion.span layoutId="tab-underline" className="absolute inset-x-0 bottom-[-1px] h-0.5 rounded-full bg-gradient-to-r from-purple-500 to-cyan-400" />}
        </button>
      ))}
    </div>
  )
}

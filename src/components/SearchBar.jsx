import { Search } from 'lucide-react'

export default function SearchBar({ value, onChange, placeholder = 'Mod ara...' }) {
  return (
    <label className="glass flex h-11 items-center gap-3 rounded-xl px-4 text-slate-400 focus-within:border-purple-400/40">
      <Search size={18} />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
      />
    </label>
  )
}

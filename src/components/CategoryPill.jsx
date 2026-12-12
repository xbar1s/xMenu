export default function CategoryPill({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm transition ${active ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-[0_0_24px_rgba(168,85,247,.25)]' : 'glass text-slate-400 hover:text-white'}`}
    >
      {children}
    </button>
  )
}

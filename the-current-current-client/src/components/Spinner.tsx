export default function Spinner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`inline-block w-5 h-5 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin ${className}`}
    />
  )
}

import { Link, useLocation } from 'react-router-dom'

const nav = [
  { to: '/', label: 'Home' },
  { to: '/stats', label: 'Stats' },
  { to: '/browse', label: 'Browse' },
  { to: '/recap', label: 'Recap' },
  { to: '/about', label: 'About' },
]

export default function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      <header className="bg-slate-800 border-b border-slate-700 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 flex items-center justify-between h-14">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-blue-400 font-bold text-lg tracking-tight">The Undercurrent</span>
            <span className="text-slate-500 text-sm hidden sm:block">89.3 FM Analytics</span>
          </Link>
          <nav className="flex gap-1">
            {nav.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  pathname === to || (to !== '/' && pathname.startsWith(to))
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
      <footer className="mt-12 border-t border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-slate-500 text-sm text-center sm:text-left">
            Love the data? The station that makes it possible needs your support.
          </p>
          <a
            href="https://support.mpr.org/current-web"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-shrink-0 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-full transition-colors shadow-lg shadow-blue-900/40"
          >
            <span>♪</span>
            <span>Support The Current</span>
          </a>
        </div>
      </footer>
    </div>
  )
}

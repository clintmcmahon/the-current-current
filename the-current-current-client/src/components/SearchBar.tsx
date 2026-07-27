import { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { searchSongs, searchArtists } from '../api/client'
import { useDebounced } from '../hooks/useDebounced'
import { songPath, artistPath } from '../utils/urls'

export default function SearchBar() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounced = useDebounced(query, 300)
  const active = debounced.length >= 2

  const { data: songs } = useQuery({
    queryKey: ['search-bar-songs', debounced],
    queryFn: () => searchSongs(debounced, 1),
    enabled: active,
  })
  const { data: artists } = useQuery({
    queryKey: ['search-bar-artists', debounced],
    queryFn: () => searchArtists(debounced, 1),
    enabled: active,
  })

  const goToSearch = () => {
    if (!query.trim()) return
    navigate(`/search?q=${encodeURIComponent(query.trim())}`)
    setOpen(false)
    setQuery('')
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={e => {
          if (e.key === 'Enter') goToSearch()
          if (e.key === 'Escape') { setOpen(false); setQuery('') }
        }}
        placeholder="Search songs or artists..."
        className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
      />

      {open && active && (
        <div className="absolute z-50 w-full mt-1 bg-slate-900 border border-slate-700 rounded-lg shadow-xl overflow-hidden">
          {artists && artists.results.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide bg-slate-800/60">Artists</div>
              {artists.results.slice(0, 3).map(a => (
                <Link key={a.artistId} to={artistPath(a)}
                  className="flex items-center justify-between px-3 py-2 hover:bg-slate-800 transition-colors"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => { setQuery(''); setOpen(false) }}
                >
                  <div className="text-sm text-slate-200 truncate">{a.artist}</div>
                  <div className="text-xs text-slate-500 flex-shrink-0 ml-3">{a.playCount.toLocaleString()} plays · {a.songCount} songs</div>
                </Link>
              ))}
            </div>
          )}

          {songs && songs.results.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide bg-slate-800/60">Songs</div>
              {songs.results.slice(0, 3).map(s => (
                <Link key={s.songUlid} to={songPath(s)}
                  className="flex items-center gap-3 px-3 py-2 hover:bg-slate-800 transition-colors"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => { setQuery(''); setOpen(false) }}
                >
                  {s.artUrl
                    ? <img src={s.artUrl} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0" />
                    : <div className="w-8 h-8 rounded bg-slate-700 flex-shrink-0 flex items-center justify-center text-slate-500 text-xs">♪</div>
                  }
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-slate-200 truncate">{s.title}</div>
                    <div className="text-xs text-slate-500 truncate">{s.artist}</div>
                  </div>
                  <div className="text-xs text-slate-500 flex-shrink-0">{s.playCount.toLocaleString()} plays</div>
                </Link>
              ))}
            </div>
          )}

          {active && songs?.results.length === 0 && artists?.results.length === 0 && (
            <div className="px-4 py-3 text-sm text-slate-500">No results for "{debounced}"</div>
          )}

          <button onMouseDown={e => e.preventDefault()} onClick={goToSearch}
            className="w-full px-4 py-2.5 text-sm text-blue-400 hover:text-blue-300 bg-slate-800/60 border-t border-slate-700 text-left transition-colors"
          >
            See all results for "{debounced}" →
          </button>
        </div>
      )}
    </div>
  )
}

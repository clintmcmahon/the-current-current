import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { Link, useSearchParams } from 'react-router-dom'
import { searchSongs, searchArtists } from '../api/client'
import { useDebounced } from '../hooks/useDebounced'
import { artistPath } from '../utils/urls'
import SongCard from '../components/SongCard'

export default function Search() {
  const [searchParams] = useSearchParams()
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [tab, setTab] = useState<'songs' | 'artists'>('songs')
  const [page, setPage] = useState(1)

  const debouncedQuery = useDebounced(query, 400)

  const { data: songs } = useQuery({
    queryKey: ['search-songs', debouncedQuery, page],
    queryFn: () => searchSongs(debouncedQuery, page),
    enabled: debouncedQuery.length >= 2 && tab === 'songs',
  })

  const { data: artists } = useQuery({
    queryKey: ['search-artists', debouncedQuery, page],
    queryFn: () => searchArtists(debouncedQuery, page),
    enabled: debouncedQuery.length >= 2 && tab === 'artists',
  })

  const handleQuery = (v: string) => {
    setQuery(v)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <Helmet>
        <title>{query ? `"${query}" — Search — Undercurrent` : 'Search — Undercurrent'}</title>
        <meta name="description" content="Search every song and artist ever played on 89.3 The Current." />
        <meta property="og:title" content="Search — Undercurrent" />
        <meta property="og:url" content="https://theundercurrent.fm/search" />
      </Helmet>
      <div>
        <h1 className="text-2xl font-bold text-white mb-4">Search</h1>
        <input
          type="text"
          value={query}
          onChange={e => handleQuery(e.target.value)}
          placeholder="Search songs or artists..."
          className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          autoFocus
        />
      </div>

      <div className="flex gap-2">
        {(['songs', 'artists'] as const).map(t => (
          <button
            key={t}
            onClick={() => { setTab(t); setPage(1) }}
            className={`px-4 py-1.5 rounded text-sm font-medium capitalize transition-colors ${
              tab === t ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'songs' && songs && (
        <div className="space-y-3">
          <p className="text-slate-400 text-sm">{songs.total.toLocaleString()} songs found</p>
          <div className="space-y-2">
            {songs.results.map(s => (
              <SongCard
                key={s.songUlid}
                songId={s.songUlid}
                title={s.title}
                artist={s.artist}
                artistId={s.artistId}
                album={s.album}
                artUrl={s.artUrl}
                playCount={s.playCount}
              />
            ))}
          </div>
          <Pagination page={page} total={songs.total} pageSize={songs.pageSize} onChange={setPage} />
        </div>
      )}

      {tab === 'artists' && artists && (
        <div className="space-y-3">
          <p className="text-slate-400 text-sm">{artists.total.toLocaleString()} artists found</p>
          <div className="space-y-2">
            {artists.results.map(a => (
              <Link
                key={a.artistId}
                to={artistPath(a)}
                className="flex items-center justify-between p-3 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors"
              >
                <div>
                  <div className="font-medium text-white">{a.artist}</div>
                  <div className="text-sm text-slate-400">{a.songCount} songs</div>
                </div>
                <div className="text-blue-400 font-medium">{a.playCount.toLocaleString()} plays</div>
              </Link>
            ))}
          </div>
          <Pagination page={page} total={artists.total} pageSize={artists.pageSize} onChange={setPage} />
        </div>
      )}

      {debouncedQuery.length < 2 && (
        <p className="text-slate-500 text-center py-8">Type at least 2 characters to search</p>
      )}
    </div>
  )
}

function Pagination({ page, total, pageSize, onChange }: { page: number; total: number; pageSize: number; onChange: (p: number) => void }) {
  const totalPages = Math.ceil(total / pageSize)
  if (totalPages <= 1) return null
  return (
    <div className="flex justify-center gap-2 pt-2">
      <button onClick={() => onChange(page - 1)} disabled={page === 1} className="px-3 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 hover:bg-slate-700">←</button>
      <span className="px-3 py-1 text-slate-400 text-sm">{page} / {totalPages}</span>
      <button onClick={() => onChange(page + 1)} disabled={page === totalPages} className="px-3 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 hover:bg-slate-700">→</button>
    </div>
  )
}


import { useState } from 'react'
import { format, subDays } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import {
  BarChart, Bar, LabelList, ComposedChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, Legend
} from 'recharts'
import { Link } from 'react-router-dom'
import { songPath, artistPath } from '../utils/urls'
import {
  getTopSongs, getTopArtists, getCatalogByYear, getNewArtistsByYear
} from '../api/client'
import SearchBar from '../components/SearchBar'
import Spinner from '../components/Spinner'

type CatalogYear = { year: number; uniqueSongs: number; totalPlays: number; playsPerSong: number }

function catalogSummary(catalog: CatalogYear[]) {
  if (catalog.length < 2) return null
  const fullYears = catalog.slice(0, -1)
  const currentYear = new Date().getFullYear()
  const thisYear = catalog.find(c => c.year === currentYear)
  const lastFullYear = fullYears[fullYears.length - 1]
  const widest = fullYears.reduce((a, b) => a.uniqueSongs > b.uniqueSongs ? a : b)
  const heaviestRotation = fullYears.reduce((a, b) => a.playsPerSong > b.playsPerSong ? a : b)
  const recentTrend = lastFullYear && catalog[catalog.length - 3]
    ? lastFullYear.uniqueSongs - catalog[catalog.length - 3].uniqueSongs
    : null
  const lines: string[] = []
  lines.push(`${widest.year} was The Current's most adventurous year on record — they played ${widest.uniqueSongs.toLocaleString()} unique songs, roughly ${Math.round(widest.uniqueSongs / 365)} different tracks every day.`)
  if (heaviestRotation.year !== widest.year)
    lines.push(`${heaviestRotation.year} had the tightest rotation: each song averaged ${heaviestRotation.playsPerSong} plays that year, compared to an all-time average of ${(fullYears.reduce((s, c) => s + c.playsPerSong, 0) / fullYears.length).toFixed(1)} plays per song.`)
  if (thisYear)
    lines.push(`So far in ${currentYear} they've played ${thisYear.uniqueSongs.toLocaleString()} unique songs — on pace for around ${Math.round(thisYear.uniqueSongs / (new Date().getMonth() + 1) * 12).toLocaleString()} by year's end.`)
  if (recentTrend !== null && Math.abs(recentTrend) > 50)
    lines.push(recentTrend > 0
      ? `The catalog has been expanding recently — ${lastFullYear.year} added ${recentTrend.toLocaleString()} more unique songs than two years prior.`
      : `The playlist has been narrowing recently — ${lastFullYear.year} had ${Math.abs(recentTrend).toLocaleString()} fewer unique songs than two years prior.`)
  return lines
}

function CatalogTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const unique = payload.find((p: any) => p.dataKey === 'uniqueSongs')
  const ratio = payload.find((p: any) => p.dataKey === 'playsPerSong')
  return (
    <div className="bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs space-y-2">
      <div className="text-slate-300 font-semibold">{label}</div>
      {unique && <div className="text-blue-400">{unique.value.toLocaleString()} unique songs</div>}
      {ratio && <div className="text-emerald-400">{ratio.value}× plays per song</div>}
    </div>
  )
}

const CURRENT_YEAR = new Date().getFullYear()
const LAUNCH_YEAR = 2006
const YEARS = Array.from({ length: CURRENT_YEAR - LAUNCH_YEAR + 1 }, (_, i) => CURRENT_YEAR - i)

const PERIOD_OPTIONS = [
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
  { label: '1 year', value: 365 },
  { label: 'All time', value: 0 },
]

export default function Stats() {
  const [days, setDays] = useState(30)
  const [selectedYear, setSelectedYear] = useState<number | null>(null)

  const isYearMode = selectedYear !== null

  const today = new Date()
  const dateRangeLabel = isYearMode
    ? selectedYear === today.getFullYear()
      ? `Jan 1 – ${format(today, 'MMM d, yyyy')}`
      : `Jan 1 – Dec 31, ${selectedYear}`
    : days === 0
      ? 'Dec 22, 2005 – present'
      : `${format(subDays(today, days), 'MMM d')} – ${format(today, 'MMM d, yyyy')}`

  const topSongsKey = isYearMode ? ['top-songs', 'year', selectedYear] : ['top-songs', days]
  const topArtistsKey = isYearMode ? ['top-artists', 'year', selectedYear] : ['top-artists', days]

  const { data: topSongs, isFetching: isFetchingSongs } = useQuery({
    queryKey: topSongsKey,
    queryFn: () => isYearMode ? getTopSongs(0, 25, selectedYear!) : getTopSongs(days, 25)
  })
  const { data: topArtists, isFetching: isFetchingArtists } = useQuery({
    queryKey: topArtistsKey,
    queryFn: () => isYearMode ? getTopArtists(0, 25, selectedYear!) : getTopArtists(days, 25)
  })
  const { data: catalog, isFetching: isFetchingCatalog } = useQuery({
    queryKey: ['catalog-by-year'],
    queryFn: getCatalogByYear,
  })
  const { data: newArtists, isFetching: isFetchingNewArtists } = useQuery({
    queryKey: ['new-artists-by-year'],
    queryFn: getNewArtistsByYear,
  })

  const maxPlays = topSongs && topSongs.length > 0 ? Math.max(...topSongs.map(s => s.playCount)) : 1

  return (
    <div className="space-y-8">
      <Helmet>
        <title>Stats — Undercurrent</title>
        <meta name="description" content="Top songs and artists on 89.3 The Current by day, week, year or all time. Play counts, hourly and daily patterns going back to 2005." />
        <meta property="og:title" content="Stats — Undercurrent" />
        <meta property="og:description" content="Top songs and artists on 89.3 The Current by day, week, year or all time." />
        <meta property="og:url" content="https://theundercurrent.fm/stats" />
      </Helmet>
      <SearchBar />
      <h1 className="text-2xl font-bold text-white">Stats</h1>

      {/* Catalog breadth chart — all-time, not affected by period filter */}
      <div className="bg-slate-800 rounded-lg p-4">
        <div className="mb-3">
          <h2 className="text-lg font-semibold text-white">Unique Songs Played per Year</h2>
          <p className="text-slate-500 text-xs mb-3">
            Bars show catalog breadth · Line shows how many times each song was played on average
          </p>
          {catalog && catalogSummary(catalog)?.map((line, i) => (
            <p key={i} className="text-sm text-slate-300 leading-relaxed mb-1">{line}</p>
          ))}
        </div>
        {isFetchingCatalog ? (
          <div className="flex justify-center items-center h-[220px]"><Spinner className="w-6 h-6" /></div>
        ) : catalog && (
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={catalog} margin={{ top: 4, right: 24, bottom: 0, left: -10 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis yAxisId="songs" tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
              <YAxis yAxisId="ratio" orientation="right" tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={v => `${v}×`} domain={[0, 'auto']} />
              <Tooltip content={<CatalogTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} formatter={(value) => value === 'uniqueSongs' ? 'Unique songs' : 'Plays per song'} />
              <Bar yAxisId="songs" dataKey="uniqueSongs" fill="#3b82f6" radius={[2, 2, 0, 0]} name="uniqueSongs" />
              <Line yAxisId="ratio" type="monotone" dataKey="playsPerSong" stroke="#10b981" strokeWidth={2} dot={false} name="playsPerSong" />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* New Artists Per Year */}
      <div className="bg-slate-800 rounded-lg p-4">
        <h2 className="text-lg font-semibold text-white mb-1">New Artists Introduced Per Year</h2>
        <p className="text-slate-500 text-xs mb-4">Artists whose first-ever play on The Current occurred that year</p>
        {isFetchingNewArtists ? (
          <div className="flex justify-center items-center h-[200px]"><Spinner className="w-6 h-6" /></div>
        ) : newArtists && (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={newArtists} margin={{ top: 16, right: 8, bottom: 0, left: -10 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }}
                formatter={(v: any) => [v.toLocaleString(), 'new artists']}
              />
              <Bar dataKey="count" fill="#8b5cf6" radius={[2, 2, 0, 0]}>
                <LabelList dataKey="count" position="top" style={{ fontSize: 8, fill: '#94a3b8' }} formatter={(v) => Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : v} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-xl font-semibold text-white">Top Songs & Artists</h2>
            <p className="text-xs text-slate-500 mt-0.5">{dateRangeLabel}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className={`flex gap-1 ${isYearMode ? 'opacity-40' : ''}`}>
              {PERIOD_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => { setDays(opt.value); setSelectedYear(null) }}
                  className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                    !isYearMode && days === opt.value
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-slate-600 text-sm">or</span>
            <select
              value={selectedYear ?? ''}
              onChange={e => {
                const v = e.target.value
                setSelectedYear(v ? Number(v) : null)
              }}
              className={`bg-slate-800 border text-sm rounded px-2 py-1.5 focus:outline-none focus:border-blue-500 transition-colors ${
                isYearMode ? 'border-blue-500 text-white' : 'border-slate-600 text-slate-300'
              }`}
            >
              <option value="">By year…</option>
              {YEARS.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
        {isYearMode && (
          <p className="text-slate-400 text-sm">
            Showing stats for <span className="text-blue-400 font-semibold">{selectedYear}</span>
            <button
              onClick={() => setSelectedYear(null)}
              className="ml-2 text-slate-500 hover:text-slate-300 text-xs underline"
            >
              clear
            </button>
          </p>
        )}
        <div className="grid md:grid-cols-2 gap-6">
        <div>
          <h2 className="text-lg font-semibold text-white mb-3">Top Songs</h2>

          {isFetchingSongs ? (
            <div className="flex justify-center py-12"><Spinner className="w-6 h-6" /></div>
          ) : (
            <div className="space-y-2">
              {topSongs?.map((song, i) => {
                const pct = Math.round((song.playCount / maxPlays) * 100)
                return (
                  <div key={song.songUlid}>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-slate-500 text-xs w-5 text-right flex-shrink-0">{i + 1}</span>
                      {song.artUrl
                        ? <img src={song.artUrl} alt="" className="w-7 h-7 rounded object-cover flex-shrink-0" />
                        : <div className="w-7 h-7 rounded bg-slate-700 flex-shrink-0" />
                      }
                      <Link
                        to={songPath(song)}
                        className="text-sm text-slate-200 hover:text-blue-400 truncate flex-1 min-w-0"
                      >
                        {song.title}
                        <span className="text-slate-500 font-normal"> — {song.artist}</span>
                      </Link>
                      <span className="text-blue-400 text-xs font-medium flex-shrink-0">{song.playCount} <span className="text-slate-500 font-normal">plays</span></span>
                    </div>
                    <div className="ml-14 h-1 bg-slate-700 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div>
          <h2 className="text-lg font-semibold text-white mb-3">Top Artists</h2>
          {isFetchingArtists ? (
            <div className="flex justify-center py-12"><Spinner className="w-6 h-6" /></div>
          ) : (
          <div className="space-y-2">
            {topArtists?.map((artist, i) => (
              <Link
                key={artist.artistId ?? artist.artist}
                to={artistPath(artist)}
                className="flex items-center gap-2 p-2 bg-slate-800 rounded hover:bg-slate-700 transition-colors"
              >
                <span className="text-slate-500 text-sm w-6 text-right flex-shrink-0">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-200 hover:text-blue-400 truncate">{artist.artist}</div>
                  <div className="text-xs text-slate-500">{artist.uniqueSongs} songs</div>
                </div>
                <span className="text-blue-400 text-sm font-medium flex-shrink-0">{artist.playCount} <span className="text-slate-500 text-xs font-normal">plays</span></span>
              </Link>
            ))}
          </div>
          )}
        </div>
      </div>
      </div>

    </div>
  )
}

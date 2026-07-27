import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { format } from 'date-fns'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from 'recharts'
import { getPlaysByDate } from '../api/client'
import { Link } from 'react-router-dom'
import { songPath } from '../utils/urls'
import SongCard from '../components/SongCard'
import SearchBar from '../components/SearchBar'
import Spinner from '../components/Spinner'

export default function Browse() {
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [selectedHour, setSelectedHour] = useState<number | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['plays-by-date', date],
    queryFn: () => getPlaysByDate(date),
  })

  const hourlyData = useMemo(() => {
    if (!data) return []
    return Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`,
      count: data.plays.filter(p => new Date(p.playedAt).getHours() === h).length,
    }))
  }, [data])

  const dailyStats = useMemo(() => {
    if (!data) return null
    const uniqueSongs = new Set(data.plays.map(p => p.song.songUlid)).size
    const uniqueArtists = new Set(data.plays.map(p => p.song.artist)).size
    return { total: data.plays.length, uniqueSongs, uniqueArtists }
  }, [data])

  const filteredPlays = useMemo(() => {
    if (!data) return []
    if (selectedHour === null) return data.plays
    return data.plays.filter(p => new Date(p.playedAt).getHours() === selectedHour)
  }, [data, selectedHour])

  const topSongs = useMemo(() => {
    const counts = new Map<string, { song: typeof filteredPlays[0]['song']; count: number }>()
    for (const play of filteredPlays) {
      const existing = counts.get(play.song.songUlid)
      if (existing) existing.count++
      else counts.set(play.song.songUlid, { song: play.song, count: 1 })
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 10)
  }, [filteredPlays])

  return (
    <div className="space-y-6">
      <Helmet>
        <title>Browse by Date — Undercurrent</title>
        <meta name="description" content="Browse every song played on 89.3 The Current on any given date since December 22, 2005." />
        <meta property="og:title" content="Browse by Date — Undercurrent" />
        <meta property="og:description" content="Browse every song played on 89.3 The Current on any given date since December 22, 2005." />
        <meta property="og:url" content="https://theundercurrent.fm/browse" />
      </Helmet>
      <SearchBar />
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-white">Browse by Date</h1>
        <input
          type="date"
          value={date}
          min="2005-12-22"
          max={format(new Date(), 'yyyy-MM-dd')}
          onChange={e => { setDate(e.target.value); setSelectedHour(null) }}
          className="bg-slate-800 border border-slate-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
        />
      </div>

      {isLoading && (
        <div className="flex justify-center py-12">
          <Spinner className="w-8 h-8" />
        </div>
      )}

      {data && dailyStats && (
        <>
          {/* Daily summary stats */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-800 rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-blue-400">{dailyStats.total}</div>
              <div className="text-xs text-slate-400 mt-0.5">Plays</div>
            </div>
            <div className="bg-slate-800 rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-blue-400">{dailyStats.uniqueSongs}</div>
              <div className="text-xs text-slate-400 mt-0.5">Unique Songs</div>
            </div>
            <div className="bg-slate-800 rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-blue-400">{dailyStats.uniqueArtists}</div>
              <div className="text-xs text-slate-400 mt-0.5">Artists</div>
            </div>
          </div>

          {/* Hourly bar chart — click to filter */}
          <div className="bg-slate-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-300">Plays by Hour</h2>
              {selectedHour !== null && (
                <button
                  onClick={() => setSelectedHour(null)}
                  className="text-xs text-slate-400 hover:text-white underline"
                >
                  Show all hours
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 mb-3">Click a bar to filter to that hour</p>
            <ResponsiveContainer width="100%" height={120}>
              <BarChart
                data={hourlyData}
                margin={{ top: 0, right: 0, bottom: 0, left: -20 }}
                onClick={(data: any) => {
                  if (data?.activePayload?.[0]) {
                    const h = data.activePayload[0].payload.hour
                    setSelectedHour((prev: number | null) => prev === h ? null : h)
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} />
                <Tooltip
                  contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }}
                  formatter={(v: any) => [v, 'plays']}
                  labelFormatter={(l) => {
                    const entry = hourlyData.find(h => h.label === l)
                    if (!entry) return l
                    const h = entry.hour
                    return h === 0 ? '12:00 AM' : h < 12 ? `${h}:00 AM` : h === 12 ? '12:00 PM' : `${h - 12}:00 PM`
                  }}
                />
                <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                  {hourlyData.map(entry => (
                    <Cell
                      key={entry.hour}
                      fill={
                        selectedHour === entry.hour
                          ? '#f59e0b'
                          : selectedHour !== null
                          ? '#334155'
                          : '#3b82f6'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top songs for the day / selected hour — only when repeats exist */}
          {topSongs.some(s => s.count > 1) && (
            <div>
              <h2 className="text-lg font-semibold text-white mb-3">
                {selectedHour !== null ? 'Most Played This Hour' : 'Most Played Today'}
              </h2>
              <div className="space-y-2">
                {topSongs.filter(s => s.count > 1).map(({ song, count }, i) => {
                  const maxCount = topSongs.filter(s => s.count > 1)[0].count
                  const pct = Math.round((count / maxCount) * 100)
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
                        <span className="text-blue-400 text-xs font-medium flex-shrink-0">
                          {count} {count === 1 ? 'play' : 'plays'}
                        </span>
                      </div>
                      <div className="ml-14 h-1 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Play list */}
          <div>
            <p className="text-slate-400 text-sm mb-3">
              {selectedHour !== null ? (
                <>
                  {filteredPlays.length} songs played on {format(new Date(date + 'T12:00:00'), 'MMMM d, yyyy')} at{' '}
                  <span className="text-yellow-400 font-medium">
                    {selectedHour === 0 ? '12 AM' : selectedHour < 12 ? `${selectedHour} AM` : selectedHour === 12 ? '12 PM' : `${selectedHour - 12} PM`}
                  </span>
                </>
              ) : (
                <>{dailyStats.total} songs played on {format(new Date(date + 'T12:00:00'), 'MMMM d, yyyy')}</>
              )}
            </p>
            <div className="space-y-2">
              {filteredPlays.map(play => (
                <SongCard
                  key={play.playId}
                  songId={play.song.songUlid}
                  title={play.song.title}
                  artist={play.song.artist}
                  album={play.song.album}
                  artUrl={play.song.artUrl}
                  playedAt={play.playedAt}
                />
              ))}
              {filteredPlays.length === 0 && selectedHour !== null && (
                <p className="text-slate-500 text-sm py-4 text-center">No plays in this hour</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

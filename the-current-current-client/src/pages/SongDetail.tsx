import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import {
  BarChart, Bar, LabelList, LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts'
import { getSong, getSongBySlug, getSongPlays, getSongFrequency, getSongAnnualRank } from '../api/client'
import { format } from 'date-fns'
import SearchBar from '../components/SearchBar'
import Spinner from '../components/Spinner'
import { songPath, artistPath } from '../utils/urls'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-xs bg-yellow-500 text-black font-bold px-1.5 py-0.5 rounded">#1</span>
  if (rank <= 10) return <span className="text-xs bg-blue-600 text-white font-bold px-1.5 py-0.5 rounded">#{rank}</span>
  if (rank <= 50) return <span className="text-xs bg-slate-600 text-slate-200 font-medium px-1.5 py-0.5 rounded">#{rank}</span>
  return <span className="text-xs text-slate-500">#{rank}</span>
}

// Custom tooltip for the rank chart
function RankTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="bg-slate-900 border border-slate-700 rounded px-3 py-2 text-xs">
      <div className="text-slate-300 font-semibold">{label}</div>
      <div className="text-blue-400">Rank #{d.rank}</div>
      <div className="text-slate-400">{d.plays} plays</div>
    </div>
  )
}

export default function SongDetail() {
  const { artistSlug, titleSlug, songUlid: directUlid } = useParams<{
    artistSlug?: string
    titleSlug?: string
    songUlid?: string
  }>()

  const { data: song, isLoading } = useQuery({
    queryKey: directUlid ? ['song', directUlid] : ['song-slug', artistSlug, titleSlug],
    queryFn: () => directUlid ? getSong(directUlid) : getSongBySlug(artistSlug!, titleSlug!),
    enabled: !!(directUlid || (artistSlug && titleSlug)),
  })

  const songUlid = song?.songUlid
  const { data: plays } = useQuery({ queryKey: ['song-plays', songUlid], queryFn: () => getSongPlays(songUlid!), enabled: !!songUlid })
  const { data: freq } = useQuery({ queryKey: ['song-freq', songUlid], queryFn: () => getSongFrequency(songUlid!), enabled: !!songUlid })
  const { data: annualRank } = useQuery({ queryKey: ['song-annual-rank', songUlid], queryFn: () => getSongAnnualRank(songUlid!), enabled: !!songUlid })

  if (isLoading) return <div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div>
  if (!song) return <div className="text-slate-400 py-12 text-center">Song not found</div>

  // Monthly time series sorted chronologically
  const monthlyData = freq
    ? [...freq.byMonth]
        .sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month)
        .map(d => ({
          label: `${MONTHS[d.month - 1]} ${d.year}`,
          year: d.year,
          month: d.month,
          count: d.count,
        }))
    : []

  // Seasonal pattern — aggregate counts by month number (1–12) across all years
  const seasonalData = MONTHS.map((name, i) => ({
    month: name,
    count: freq?.byMonth.filter(d => d.month === i + 1).reduce((s, d) => s + d.count, 0) ?? 0,
  }))

  // Best rank ever
  const bestRank = annualRank ? Math.min(...annualRank.map(r => r.rank)) : null
  const bestRankYear = annualRank?.find(r => r.rank === bestRank)?.year

  const canonicalUrl = `https://theundercurrent.fm${songPath(song)}`
  const firstPlayedYear = song.firstPlayed ? new Date(song.firstPlayed).getFullYear() : null
  const lastPlayedFormatted = song.lastPlayed ? format(new Date(song.lastPlayed), 'MMMM yyyy') : null

  const metaDescription = [
    `${song.title} by ${song.artist} has been played ${song.playCount.toLocaleString()} times on 89.3 The Current`,
    firstPlayedYear ? `since ${firstPlayedYear}` : null,
  ].filter(Boolean).join(' ') + '.'
    + (bestRank ? ` Best ranked #${bestRank} in ${bestRankYear}.` : '')
    + (lastPlayedFormatted ? ` Last aired ${lastPlayedFormatted}.` : '')

  const ogTitle = `${song.title} — ${song.artist} | 89.3 The Current play history`

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'MusicRecording',
    name: song.title,
    byArtist: { '@type': 'MusicGroup', name: song.artist },
    url: canonicalUrl,
    ...(song.album ? { inAlbum: { '@type': 'MusicAlbum', name: song.album } } : {}),
    ...(song.artUrl ? { image: song.artUrl } : {}),
    ...(firstPlayedYear ? { datePublished: String(firstPlayedYear) } : {}),
  }

  return (
    <div className="space-y-6">
      <Helmet>
        <title>{song.title} — {song.artist} — {song.playCount.toLocaleString()} plays on 89.3 The Current | Undercurrent</title>
        <meta name="description" content={metaDescription} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="music.song" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={ogTitle} />
        <meta property="og:description" content={`${song.playCount.toLocaleString()} plays on 89.3 The Current${firstPlayedYear ? ` since ${firstPlayedYear}` : ''}${bestRank ? ` · Best rank #${bestRank}` : ''}`} />
        {song.artUrl && <meta property="og:image" content={song.artUrl} />}
        <meta name="twitter:card" content={song.artUrl ? 'summary_large_image' : 'summary'} />
        <meta name="twitter:title" content={ogTitle} />
        <meta name="twitter:description" content={metaDescription} />
        {song.artUrl && <meta name="twitter:image" content={song.artUrl} />}
      </Helmet>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SearchBar />
      <div className="flex gap-4">
        {song.artUrl ? (
          <img src={song.artUrl} alt={song.album ?? song.title} className="w-24 h-24 rounded-lg object-cover flex-shrink-0" />
        ) : (
          <div className="w-24 h-24 rounded-lg bg-slate-700 flex-shrink-0 flex items-center justify-center text-4xl text-slate-500">♪</div>
        )}
        <div>
          <h1 className="text-2xl font-bold text-white">{song.title}</h1>
          <Link to={artistPath(song)} className="text-blue-400 hover:text-blue-300 font-medium">{song.artist}</Link>
          {song.album && <p className="text-slate-400 text-sm mt-1">{song.album}</p>}
          <div className="flex flex-wrap gap-2 mt-3">
            <a
              href={
                song.spotifyId
                  ? `https://open.spotify.com/track/${song.spotifyId}`
                  : `https://open.spotify.com/search/${encodeURIComponent(`${song.artist} ${song.title}`)}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium bg-[#1DB954] hover:bg-[#1ed760] text-black px-3 py-1.5 rounded-full transition-colors"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
              {song.spotifyId ? 'Open in Spotify' : 'Search on Spotify'}
            </a>
            <a
              href={`https://music.apple.com/search?term=${encodeURIComponent(`${song.artist} ${song.title}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium bg-[#9b1a1a] hover:bg-[#b32020] text-white px-3 py-1.5 rounded-full transition-colors"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>
              Search on Apple Music
            </a>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Plays', value: song.playCount.toLocaleString() },
          { label: 'Duration', value: song.duration ?? '—' },
          { label: 'First Played', value: song.firstPlayed ? format(new Date(song.firstPlayed), 'MMM d, yyyy') : '—' },
          { label: 'Last Played', value: song.lastPlayed ? format(new Date(song.lastPlayed), 'MMM d, yyyy') : '—' },
        ].map(({ label, value }) => (
          <div key={label} className="bg-slate-800 rounded-lg p-4 text-center">
            <div className="text-xl font-bold text-blue-400">{value}</div>
            <div className="text-xs text-slate-400 mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* Annual rank chart — career arc */}
      {annualRank && annualRank.length > 0 && (
        <div className="bg-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-semibold text-slate-300">Career on The Current</h2>
            {bestRank && (
              <span className="text-xs text-slate-500">
                Best: <span className="text-yellow-400 font-semibold">#{bestRank}</span> in {bestRankYear}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-3">Annual ranking among all songs played that year</p>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={annualRank} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis
                reversed
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                tickFormatter={v => `#${v}`}
                domain={['auto', 'auto']}
              />
              <Tooltip content={<RankTooltip />} />
              {bestRank && bestRank <= 10 && (
                <ReferenceLine y={10} stroke="#3b82f6" strokeDasharray="3 3" strokeOpacity={0.4} />
              )}
              <Line
                type="monotone"
                dataKey="rank"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ fill: '#f59e0b', r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {freq && monthlyData.length > 0 && (
        <div className="bg-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-300 mb-1">Play History Over Time</h2>
          <p className="text-xs text-slate-500 mb-3">Monthly play count since first air date</p>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={monthlyData} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 9, fill: '#94a3b8' }}
                interval="preserveStartEnd"
                tickFormatter={(_label, i) => {
                  const d = monthlyData[i]
                  return d?.month === 1 ? String(d.year) : ''
                }}
              />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }}
                formatter={(v: any) => [v, 'plays']}
              />
              <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {freq && (
        <div className="bg-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-300 mb-1">Seasonal Pattern</h2>
          <p className="text-xs text-slate-500 mb-3">Total plays per month of the year, across all years</p>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={seasonalData} margin={{ top: 16, right: 8, bottom: 0, left: -20 }}>
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }}
                formatter={(v: any) => [v, 'plays']}
              />
              <Bar dataKey="count" fill="#8b5cf6" radius={[2, 2, 0, 0]}>
                <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#94a3b8' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {song.playsPerYear.length > 0 && (
        <div className="bg-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-300 mb-3">Plays per Year</h2>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={song.playsPerYear} margin={{ top: 16, right: 0, bottom: 0, left: -20 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <Tooltip contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }} />
              <Bar dataKey="count" fill="#10b981" radius={[2, 2, 0, 0]}>
                <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#94a3b8' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Annual rank table */}
      {annualRank && annualRank.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-white mb-3">Year-by-Year Rankings</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {annualRank.map(r => (
              <div key={r.year} className="bg-slate-800 rounded-lg p-3 flex items-center justify-between">
                <span className="text-slate-400 text-sm">{r.year}</span>
                <div className="text-right">
                  <RankBadge rank={r.rank} />
                  <div className="text-xs text-slate-500 mt-0.5">{r.plays} plays</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {plays && plays.results.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-white mb-3">Play History</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {plays.results.map(p => (
              <div key={p.playId} className="flex justify-between items-center px-3 py-2 bg-slate-800 rounded text-sm">
                <span className="text-slate-300">{format(new Date(p.playedAt), 'MMM d, yyyy')}</span>
                <span className="text-slate-500">{format(new Date(p.playedAt), 'h:mm a')}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

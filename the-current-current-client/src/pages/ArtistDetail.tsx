import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { format } from 'date-fns'
import {
  BarChart, Bar, LabelList, LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer
} from 'recharts'
import { getArtist, getArtistAnnualRank } from '../api/client'
import SearchBar from '../components/SearchBar'
import Spinner from '../components/Spinner'
import { songPath } from '../utils/urls'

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

export default function ArtistDetail() {
  const { artistSlug } = useParams<{ artistSlug: string }>()

  const { data: artist, isLoading } = useQuery({
    queryKey: ['artist', artistSlug],
    queryFn: () => getArtist(artistSlug!),
    enabled: !!artistSlug,
  })

  const { data: annualRank } = useQuery({
    queryKey: ['artist-annual-rank', artist?.artistId],
    queryFn: () => getArtistAnnualRank(artist!.artistId),
    enabled: !!artist?.artistId,
  })

  if (isLoading) return <div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div>
  if (!artist) return <div className="text-slate-400 py-12 text-center">Artist not found</div>

  const bestRank = annualRank ? Math.min(...annualRank.map(r => r.rank)) : null
  const bestRankYear = annualRank?.find(r => r.rank === bestRank)?.year

  // Peak year by plays
  const peakYear = artist.playsPerYear.length > 0
    ? artist.playsPerYear.reduce((a, b) => a.count > b.count ? a : b)
    : null

  const firstYear = artist.playsPerYear.length > 0 ? Math.min(...artist.playsPerYear.map(y => y.year)) : null
  const lastYear = artist.playsPerYear.length > 0 ? Math.max(...artist.playsPerYear.map(y => y.year)) : null

  const metaDescription = [
    `${artist.artist} has been played ${artist.totalPlays.toLocaleString()} times on 89.3 The Current across ${artist.songCount} song${artist.songCount !== 1 ? 's' : ''}`,
    firstYear && lastYear && firstYear !== lastYear ? `from ${firstYear} to ${lastYear}` : firstYear ? `since ${firstYear}` : null,
  ].filter(Boolean).join(' ') + '.'
    + (bestRank ? ` Best ranked #${bestRank} in ${bestRankYear}.` : '')
    + (peakYear ? ` Peak year: ${peakYear.year} with ${peakYear.count.toLocaleString()} plays.` : '')

  const ogTitle = `${artist.artist} — ${artist.totalPlays.toLocaleString()} plays on 89.3 The Current`
  const canonicalUrl = `https://theundercurrent.fm/artists/${artistSlug}`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'MusicGroup',
    name: artist.artist,
    url: canonicalUrl,
  }

  return (
    <div className="space-y-6">
      <Helmet>
        <title>{artist.artist} — {artist.totalPlays.toLocaleString()} plays on 89.3 The Current | Undercurrent</title>
        <meta name="description" content={metaDescription} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={ogTitle} />
        <meta property="og:description" content={`${artist.songCount} songs · ${artist.totalPlays.toLocaleString()} plays${bestRank ? ` · Best rank #${bestRank} in ${bestRankYear}` : ''} on 89.3 The Current`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={ogTitle} />
        <meta name="twitter:description" content={metaDescription} />
      </Helmet>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SearchBar />
      <div>
        <h1 className="text-2xl font-bold text-white">{artist.artist}</h1>
        <p className="text-slate-400 text-sm mt-1">
          {artist.totalPlays.toLocaleString()} plays · {artist.songCount} songs
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-slate-800 rounded-lg p-4 text-center">
          <div className="text-xl font-bold text-blue-400">{artist.totalPlays.toLocaleString()}</div>
          <div className="text-xs text-slate-400 mt-1">Total Plays</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-4 text-center">
          <div className="text-xl font-bold text-blue-400">{artist.songCount}</div>
          <div className="text-xs text-slate-400 mt-1">Songs Played</div>
        </div>
        {bestRank && (
          <div className="bg-slate-800 rounded-lg p-4 text-center">
            <div className="text-xl font-bold text-yellow-400">#{bestRank}</div>
            <div className="text-xs text-slate-400 mt-1">Best Rank ({bestRankYear})</div>
          </div>
        )}
      </div>

      {/* Career rank chart */}
      {annualRank && annualRank.length > 0 && (
        <div className="bg-slate-800 rounded-lg p-4">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-semibold text-slate-300">Career on The Current</h2>
            {peakYear && (
              <span className="text-xs text-slate-500">
                Peak plays: <span className="text-emerald-400 font-semibold">{peakYear.count}</span> in {peakYear.year}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-3">Annual ranking among all artists played that year</p>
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

      {artist.playsPerYear.length > 0 && (
        <div className="bg-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-300 mb-3">Plays per Year</h2>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={artist.playsPerYear} margin={{ top: 16, right: 0, bottom: 0, left: -20 }}>
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <Tooltip contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }} />
              <Bar dataKey="count" fill="#3b82f6" radius={[2, 2, 0, 0]}>
                <LabelList dataKey="count" position="top" style={{ fontSize: 9, fill: '#94a3b8' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Year-by-year rank table */}
      {annualRank && annualRank.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-white mb-3">Year-by-Year Rankings</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {annualRank.map(r => (
              <div key={r.year} className="bg-slate-800 rounded-lg p-3 flex items-center justify-between">
                <span className="text-slate-400 text-sm">{r.year}</span>
                <div className="text-right">
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                    r.rank === 1 ? 'bg-yellow-500 text-black'
                    : r.rank <= 10 ? 'bg-blue-600 text-white'
                    : r.rank <= 50 ? 'bg-slate-600 text-slate-200'
                    : 'text-slate-500'
                  }`}>
                    #{r.rank}
                  </span>
                  <div className="text-xs text-slate-500 mt-0.5">{r.plays} plays</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-white mb-3">
          Songs <span className="text-slate-500 font-normal text-base">— ranked by plays</span>
        </h2>
        <div className="space-y-2">
          {artist.songs.map((song, i) => (
            <div key={song.songUlid} className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
              <span className="text-slate-500 text-xs w-5 text-right flex-shrink-0">{i + 1}</span>
              {song.artUrl
                ? <img src={song.artUrl} alt="" className="w-10 h-10 rounded object-cover flex-shrink-0" />
                : <div className="w-10 h-10 rounded bg-slate-700 flex-shrink-0 flex items-center justify-center text-slate-500 text-sm">♪</div>
              }
              <div className="flex-1 min-w-0">
                <Link to={songPath({ title: song.title, artist: artist.artist })} className="text-sm font-medium text-slate-100 hover:text-blue-400 truncate block">
                  {song.title}
                </Link>
                {song.album && <div className="text-xs text-slate-500 truncate">{song.album}</div>}
              </div>
              <div className="text-right flex-shrink-0">
                <div className="text-sm font-medium text-blue-400">{song.playCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">plays</span></div>
                {song.lastPlayed && <div className="text-xs text-slate-500">last {format(new Date(song.lastPlayed), 'MMM yyyy')}</div>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

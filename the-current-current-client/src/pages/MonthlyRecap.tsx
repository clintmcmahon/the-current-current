import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { getMonthlyRecap } from '../api/client'
import type { MonthlyRecap as MonthlyRecapType } from '../api/client'
import Spinner from '../components/Spinner'
import SearchBar from '../components/SearchBar'
import { songPath, artistPath } from '../utils/urls'

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
]

function monthNameToNum(name: string): number {
  const i = MONTH_NAMES.indexOf(name.toLowerCase())
  return i >= 0 ? i + 1 : 1
}

function monthNumToName(n: number): string {
  return MONTH_NAMES[n - 1] ?? 'january'
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate()
}

function prevMonthPath(year: number, month: number): string {
  const [py, pm] = month === 1 ? [year - 1, 12] : [year, month - 1]
  return `/recap/${py}/${monthNumToName(pm)}`
}

function nextMonthPath(year: number, month: number): string {
  const [ny, nm] = month === 12 ? [year + 1, 1] : [year, month + 1]
  return `/recap/${ny}/${monthNumToName(nm)}`
}

function generateNarrative(recap: MonthlyRecapType, isCurrentMonth: boolean): string[] {
  const { monthName, year, totalPlays, priorMonthPlays, uniqueSongs, uniqueArtists, newSongCount, topSongs, topArtists } = recap
  if (totalPlays === 0) return [`No play data found for ${monthName} ${year}.`]

  const lines: string[] = []
  const soFar = isCurrentMonth ? ' so far this month' : ''
  const logged = isCurrentMonth ? 'has logged' : 'logged'

  const playChange = priorMonthPlays > 0
    ? Math.round((totalPlays - priorMonthPlays) / priorMonthPlays * 100)
    : null
  const changeStr = !isCurrentMonth && playChange !== null
    ? playChange > 3 ? `, up ${playChange}% from the month before`
    : playChange < -3 ? `, down ${Math.abs(playChange)}% from the month before`
    : ', roughly the same as the prior month'
    : ''

  lines.push(
    `The Current ${logged} ${totalPlays.toLocaleString()} plays${soFar}${changeStr}. ` +
    `DJs have reached into a catalog of ${uniqueSongs.toLocaleString()} unique songs from ${uniqueArtists.toLocaleString()} different artists.`
  )

  if (topSongs.length > 0) {
    const top = topSongs[0]
    const perDay = Math.round(top.playCount / daysInMonth(year, recap.month))
    lines.push(
      `"${top.title}" by ${top.artist} is the most-played song${soFar} with ${top.playCount} spins` +
      (perDay > 1 ? ` — about ${perDay} times a day` : '') + '.'
    )
  }

  if (topArtists.length > 0) {
    const topA = topArtists[0]
    const runner = topArtists[1]
    lines.push(
      `${topA.artist} tops the artist chart with ${topA.playCount} plays across ${topA.uniqueSongs} track${topA.uniqueSongs !== 1 ? 's' : ''}` +
      (runner ? `, edging out ${runner.artist} (${runner.playCount} plays)` : '') + '.'
    )
  }

  if (newSongCount > 0) {
    lines.push(
      `The station has${isCurrentMonth ? '' : ''} debuted ${newSongCount.toLocaleString()} song${newSongCount !== 1 ? 's' : ''} that had never aired on The Current before${isCurrentMonth ? ' — and the month isn\'t over yet' : ''}.`
    )
  }

  return lines
}

const LAUNCH_YEAR = 2005

export default function MonthlyRecap() {
  const { year: yearParam, month: monthParam } = useParams<{ year?: string; month?: string }>()
  const navigate = useNavigate()
  const today = new Date()

  const year = yearParam ? parseInt(yearParam, 10) : today.getFullYear()
  const month = monthParam ? monthNameToNum(monthParam) : today.getMonth() + 1
  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth() + 1

  const canGoPrev = !(year === LAUNCH_YEAR && month <= 12 && year <= LAUNCH_YEAR)
  const [nextY, nextM] = month === 12 ? [year + 1, 1] : [year, month + 1]
  const canGoNext = new Date(nextY, nextM - 1, 1) <= today

  const { data: recap, isFetching } = useQuery({
    queryKey: ['monthly-recap', year, month],
    queryFn: () => getMonthlyRecap(year, month),
    staleTime: isCurrentMonth ? 5 * 60 * 1000 : Infinity,
  })

  const chartData = recap?.playsPerDay.map(d => ({ day: d.day, plays: d.count })) ?? []
  const maxSongPlays = recap && recap.topSongs.length > 0 ? Math.max(...recap.topSongs.map(s => s.playCount)) : 1
  const displayMonth = recap?.monthName ?? (monthParam ? monthParam.charAt(0).toUpperCase() + monthParam.slice(1) : '')
  const title = `${displayMonth} ${year} — Monthly Recap`

  return (
    <div className="space-y-8">
      <Helmet>
        <title>{title} — Undercurrent</title>
        <meta name="description" content={`Monthly playlist recap for ${displayMonth} ${year} on 89.3 The Current. Top songs, top artists, new debuts, and play trends.`} />
        <meta property="og:title" content={`${title} — Undercurrent`} />
        <meta property="og:url" content={`https://theundercurrent.fm/recap/${year}/${monthNumToName(month)}`} />
      </Helmet>
      <SearchBar />

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Monthly Recap</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(prevMonthPath(year, month))}
            disabled={!canGoPrev}
            className="px-3 py-1.5 rounded text-sm bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            ← Prev
          </button>
          <span className="text-slate-400 text-sm px-2 min-w-[140px] text-center">
            {displayMonth} {year}
          </span>
          <button
            onClick={() => navigate(nextMonthPath(year, month))}
            disabled={!canGoNext}
            className="px-3 py-1.5 rounded text-sm bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next →
          </button>
        </div>
      </div>

      {isFetching && (
        <div className="flex justify-center py-20"><Spinner className="w-8 h-8" /></div>
      )}

      {!isFetching && recap && (
        <>
          {/* Header */}
          <div>
            <h2 className="text-3xl font-bold text-white">{recap.monthName} {recap.year} on The Current</h2>
            {isCurrentMonth ? (
              <p className="text-amber-400 text-sm mt-1 font-medium">Month in progress — data reflects plays so far</p>
            ) : (
              <p className="text-slate-400 mt-1">A monthly look at what 89.3 FM played</p>
            )}
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              {
                label: isCurrentMonth ? 'Plays So Far' : 'Total Plays',
                value: recap.totalPlays.toLocaleString(),
                sub: !isCurrentMonth && recap.priorMonthPlays > 0
                  ? (() => {
                      const pct = Math.round((recap.totalPlays - recap.priorMonthPlays) / recap.priorMonthPlays * 100)
                      return pct === 0 ? 'same as prior month'
                        : pct > 0 ? `+${pct}% vs prior month`
                        : `${pct}% vs prior month`
                    })()
                  : null,
                subColor: !isCurrentMonth && recap.priorMonthPlays > 0
                  ? recap.totalPlays >= recap.priorMonthPlays ? 'text-emerald-400' : 'text-red-400'
                  : undefined
              },
              { label: 'Unique Songs', value: recap.uniqueSongs.toLocaleString(), sub: null },
              { label: 'Unique Artists', value: recap.uniqueArtists.toLocaleString(), sub: null },
              {
                label: 'New Debuts',
                value: recap.newSongCount.toLocaleString(),
                sub: isCurrentMonth ? 'so far this month' : 'first-ever plays',
                subColor: 'text-slate-500'
              },
            ].map(({ label, value, sub, subColor }) => (
              <div key={label} className="bg-slate-800 rounded-lg p-4 text-center">
                <div className="text-2xl font-bold text-blue-400">{value}</div>
                <div className="text-xs text-slate-400 mt-1">{label}</div>
                {sub && <div className={`text-xs mt-0.5 ${subColor ?? 'text-slate-500'}`}>{sub}</div>}
              </div>
            ))}
          </div>

          {/* Narrative */}
          <div className="bg-slate-800 rounded-lg p-5 space-y-3">
            {generateNarrative(recap, isCurrentMonth).map((line, i) => (
              <p key={i} className="text-slate-300 leading-relaxed">{line}</p>
            ))}
          </div>

          {/* Plays per day */}
          {chartData.length > 0 && (
            <div className="bg-slate-800 rounded-lg p-4">
              <h3 className="text-base font-semibold text-white mb-1">Plays Per Day</h3>
              <p className="text-slate-500 text-xs mb-3">
                Total songs played each day{isCurrentMonth ? ' so far' : ''} in {recap.monthName}
              </p>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -10 }}>
                  <defs>
                    <linearGradient id="playsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} interval={4} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: 'none', fontSize: 12 }}
                    formatter={(v: any) => [v, 'plays']}
                    labelFormatter={v => `Day ${v}`}
                  />
                  <Area type="monotone" dataKey="plays" stroke="#3b82f6" strokeWidth={2} fill="url(#playsGrad)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Top Songs + Top Artists */}
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-lg font-semibold text-white mb-3">
                Top Songs{isCurrentMonth ? ' So Far' : ''}
              </h3>
              <div className="space-y-2">
                {recap.topSongs.map((song, i) => {
                  const pct = Math.round((song.playCount / maxSongPlays) * 100)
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
                          {song.playCount} <span className="text-slate-500 font-normal">plays</span>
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

            <div>
              <h3 className="text-lg font-semibold text-white mb-3">
                Top Artists{isCurrentMonth ? ' So Far' : ''}
              </h3>
              <div className="space-y-2">
                {recap.topArtists.map((artist, i) => (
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
                    <span className="text-blue-400 text-sm font-medium flex-shrink-0">
                      {artist.playCount} <span className="text-slate-500 text-xs font-normal">plays</span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* New to Rotation */}
          {recap.newToRotation.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-white mb-1">New to Rotation</h3>
              <p className="text-slate-500 text-xs mb-3">
                Songs making their debut on The Current{isCurrentMonth ? ' so far' : ''} in {recap.monthName}
              </p>
              <div className="space-y-2">
                {recap.newToRotation.map(song => (
                  <div key={song.songUlid} className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
                    {song.artUrl
                      ? <img src={song.artUrl} alt="" className="w-10 h-10 rounded object-cover flex-shrink-0" />
                      : <div className="w-10 h-10 rounded bg-slate-700 flex-shrink-0 flex items-center justify-center text-slate-500 text-sm">♪</div>
                    }
                    <div className="flex-1 min-w-0">
                      <Link to={songPath(song)} className="text-sm font-medium text-slate-100 hover:text-blue-400 truncate block">
                        {song.title}
                      </Link>
                      <div className="text-xs text-slate-400 truncate">{song.artist}</div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-xs text-emerald-400 font-medium">debut</div>
                      <div className="text-xs text-slate-500">{song.playCount} plays</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {!isFetching && !recap && (
        <p className="text-slate-500 text-center py-12">No data available for this month.</p>
      )}
    </div>
  )
}

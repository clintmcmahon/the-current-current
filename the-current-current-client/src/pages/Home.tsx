import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { format } from 'date-fns'
import {
  getOverview, getTopSongs, getIngestionStatus,
  getNewToRotation, getTrending, getOnThisDay, getTheVault
} from '../api/client'
import type { TrendingSong } from '../api/client'
import SearchBar from '../components/SearchBar'
import Spinner from '../components/Spinner'
import { songPath } from '../utils/urls'

function TrendingRow({ song, isRiser }: { song: TrendingSong; isRiser: boolean }) {
  const isNew = song.priorPlays === 0
  return (
    <div className="flex items-center gap-2 p-2 bg-slate-800 rounded">
      {song.artUrl && <img src={song.artUrl} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0" />}
      <div className="flex-1 min-w-0">
        <Link to={songPath(song)} className="text-sm font-medium text-slate-200 hover:text-blue-400 truncate block">
          {song.title}
        </Link>
        <div className="text-xs text-slate-500 truncate">{song.artist}</div>
      </div>
      <div className="flex-shrink-0 text-right">
        <div className={`text-xs font-bold ${isRiser ? 'text-emerald-400' : 'text-red-400'}`}>
          {isRiser ? '▲' : '▼'}{' '}
          {isNew ? 'new' : song.pctChange != null ? `${Math.abs(song.pctChange)}%` : `${Math.abs(song.change)}`}
        </div>
        <div className="text-xs text-slate-500">{song.currentPlays} plays</div>
      </div>
    </div>
  )
}


export default function Home() {
  const { data: overview } = useQuery({ queryKey: ['overview'], queryFn: getOverview })
  const { data: topSongs } = useQuery({ queryKey: ['top-songs', 7], queryFn: () => getTopSongs(7, 10) })
  const { data: newRotation, isLoading: isLoadingRotation } = useQuery({ queryKey: ['new-rotation'], queryFn: () => getNewToRotation(30, 10) })
  const { data: trending } = useQuery({ queryKey: ['trending'], queryFn: () => getTrending(10) })
  const { data: onThisDay } = useQuery({ queryKey: ['on-this-day'], queryFn: () => getOnThisDay(10) })
  const { data: vault } = useQuery({ queryKey: ['vault'], queryFn: () => getTheVault(10) })
  const { data: ingestion } = useQuery({
    queryKey: ['ingestion'],
    queryFn: getIngestionStatus,
    refetchInterval: (q) => q.state.data?.isRunning ? 5000 : false,
  })

  return (
    <div className="space-y-8">
      <Helmet>
        <title>Undercurrent — 89.3 The Current Playlist Analytics</title>
        <meta name="description" content="Every song played on 89.3 The Current since December 22, 2005. Search, explore and analyze two million plays from Minnesota Public Radio's independent music station." />
        <meta property="og:title" content="Undercurrent — 89.3 The Current Playlist Analytics" />
        <meta property="og:description" content="Every song played on 89.3 The Current since December 22, 2005. Search, explore and analyze two million plays from Minnesota Public Radio's independent music station." />
        <meta property="og:url" content="https://theundercurrent.fm/" />
      </Helmet>
      <div>
        <h1 className="text-3xl font-bold text-white mb-1">The Undercurrent</h1>
        <p className="text-slate-400">89.3 FM playlist analytics — every song since December 22, 2005</p>
      </div>

      <SearchBar />

      {ingestion?.isRunning && (
        <div className="bg-blue-900/40 border border-blue-700 rounded-lg p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-blue-300 font-medium text-sm">Ingesting historical data...</span>
            <span className="text-blue-400 text-sm">{ingestion.progressPercent}%</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-2">
            <div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${ingestion.progressPercent}%` }} />
          </div>
          {ingestion.currentDate && (
            <p className="text-slate-400 text-xs mt-1">Processing {ingestion.currentDate}</p>
          )}
        </div>
      )}

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Total Plays', value: overview.totalPlays.toLocaleString() },
            { label: 'Unique Songs', value: overview.totalUniqueSongs.toLocaleString() },
            { label: 'Unique Artists', value: overview.totalUniqueArtists.toLocaleString() },
            { label: 'Years of Data', value: overview.earliestPlay ? `${new Date(overview.earliestPlay).getFullYear()}–now` : '—' },
          ].map(({ label, value }) => (
            <div key={label} className="bg-slate-800 rounded-lg p-4 text-center">
              <div className="text-2xl font-bold text-blue-400">{value}</div>
              <div className="text-xs text-slate-400 mt-1">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Top Songs + New to Rotation */}
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <div className="mb-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Top Songs This Week</h2>
              <Link to="/stats" className="text-sm text-blue-400 hover:text-blue-300">More →</Link>
            </div>
            <p className="text-slate-500 text-xs">Most played on 89.3 The Current in the last 7 days</p>
          </div>
          <div className="space-y-2">
            {topSongs?.map((song, i) => (
              <div key={song.songUlid} className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
                <span className="text-slate-500 text-xs w-5 text-right flex-shrink-0">{i + 1}</span>
                {song.artUrl
                  ? <img src={song.artUrl} alt="" className="w-10 h-10 rounded object-cover flex-shrink-0" />
                  : <div className="w-10 h-10 rounded bg-slate-700 flex-shrink-0 flex items-center justify-center text-slate-500 text-sm">♪</div>
                }
                <div className="flex-1 min-w-0">
                  <Link to={songPath(song)} className="text-sm font-medium text-slate-200 hover:text-blue-400 truncate block">
                    {song.title}
                  </Link>
                  <div className="text-xs text-slate-400 truncate">{song.artist}</div>
                </div>
                <div className="flex-shrink-0 text-right">
                  <div className="text-xs font-medium invisible">new</div>
                  <div className="text-xs text-blue-400 font-medium">{song.playCount} plays</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-white">New to Rotation</h2>
            <p className="text-slate-500 text-xs">Songs appearing on The Current for the first time in the last 30 days</p>
          </div>
          <div className="space-y-2">
            {isLoadingRotation && (
              <div className="flex justify-center py-8">
                <Spinner className="w-6 h-6" />
              </div>
            )}
            {newRotation?.map(song => (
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
                  <div className="text-xs text-emerald-400 font-medium">new</div>
                  <div className="text-xs text-slate-500">{song.playCount} plays</div>
                </div>
              </div>
            ))}
            {!isLoadingRotation && (!newRotation || newRotation.length === 0) && (
              <p className="text-slate-500 text-sm py-4 text-center">No new songs this month yet</p>
            )}
          </div>
        </div>
      </div>

      {/* Trending This Month */}
      {trending && (trending.risers.length > 0 || trending.fallers.length > 0) && (
        <div>
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-white">Trending This Month</h2>
            <p className="text-slate-500 text-xs">Last 30 days vs. the 30 days prior</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-emerald-400 mb-2">Rising ▲</h3>
              <div className="space-y-2">
                {trending.risers.map(song => <TrendingRow key={song.songUlid} song={song} isRiser={true} />)}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-400 mb-2">Cooling ▼</h3>
              <div className="space-y-2">
                {trending.fallers.map(song => <TrendingRow key={song.songUlid} song={song} isRiser={false} />)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* On This Day + The Vault */}
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-white">On This Day</h2>
            <p className="text-slate-500 text-xs">What The Current played on {format(new Date(), 'MMMM d')} in years past</p>
          </div>
          <div className="space-y-2">
            {onThisDay?.map(play => (
              <div key={play.playId} className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
                {play.song.artUrl
                  ? <img src={play.song.artUrl} alt="" className="w-10 h-10 rounded object-cover flex-shrink-0" />
                  : <div className="w-10 h-10 rounded bg-slate-700 flex-shrink-0 flex items-center justify-center text-slate-500 text-sm">♪</div>
                }
                <div className="flex-1 min-w-0">
                  <Link to={songPath({ title: play.song.title, artist: play.song.artist })} className="text-sm font-medium text-slate-100 hover:text-blue-400 truncate block">
                    {play.song.title}
                  </Link>
                  <div className="text-xs text-slate-400 truncate">{play.song.artist}</div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-sm font-bold text-blue-400">{new Date(play.playedAt).getFullYear()}</div>
                  <div className="text-xs text-slate-500">{format(new Date(play.playedAt), 'MMM d')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-white">The Vault</h2>
            <p className="text-slate-500 text-xs">Songs The Current played heavily, then dropped — ranked by plays × years absent</p>
          </div>
          <div className="space-y-2">
            {vault?.map(song => (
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
                  {song.peakYear && song.peakYearPlays ? (
                    <div className="text-xs font-medium text-amber-400">{song.peakYearPlays}× in {song.peakYear}</div>
                  ) : (
                    <div className="text-xs font-medium text-amber-400">{song.totalPlays} plays</div>
                  )}
                  <div className="text-xs text-slate-500">gone {song.yearsAbsent} yr{song.yearsAbsent !== 1 ? 's' : ''}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  )
}

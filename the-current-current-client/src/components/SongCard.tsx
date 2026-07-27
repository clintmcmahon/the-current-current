import { Link } from 'react-router-dom'
import { songPath, artistPath } from '../utils/urls'

interface Props {
  songId: string
  title: string
  artist: string
  artistId?: string
  album?: string
  artUrl?: string
  playCount?: number
  playedAt?: string
}

export default function SongCard({ title, artist, artistId, album, artUrl, playCount, playedAt }: Props) {
  return (
    <div className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg hover:bg-slate-750 transition-colors">
      {artUrl ? (
        <img src={artUrl} alt={album ?? title} className="w-12 h-12 rounded object-cover flex-shrink-0" />
      ) : (
        <div className="w-12 h-12 rounded bg-slate-700 flex-shrink-0 flex items-center justify-center text-slate-500">♪</div>
      )}
      <div className="flex-1 min-w-0">
        <Link to={songPath({ title, artist })} className="font-medium text-slate-100 hover:text-blue-400 truncate block">
          {title}
        </Link>
        <div className="text-sm text-slate-400 truncate">
          {artistId ? (
            <Link to={artistPath({ artistId, artist })} className="hover:text-blue-400">{artist}</Link>
          ) : (
            artist
          )}
          {album && <span className="text-slate-500"> · {album}</span>}
        </div>
      </div>
      <div className="flex-shrink-0 text-right">
        {playCount !== undefined && (
          <div className="text-sm font-medium text-blue-400">{playCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">plays</span></div>
        )}
        {playedAt && (
          <div className="text-xs text-slate-500">
            {new Date(playedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        )}
      </div>
    </div>
  )
}

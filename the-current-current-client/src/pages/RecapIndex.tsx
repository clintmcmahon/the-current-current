import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { getRecapIndex } from '../api/client'
import type { RecapIndexEntry } from '../api/client'
import SearchBar from '../components/SearchBar'
import Spinner from '../components/Spinner'

function recapPath(entry: RecapIndexEntry): string {
  return `/recap/${entry.year}/${entry.monthName.toLowerCase()}`
}

function briefDescription(entry: RecapIndexEntry): string {
  const parts = [
    `${entry.totalPlays.toLocaleString()} plays`,
    `${entry.uniqueSongs.toLocaleString()} unique songs`,
  ]
  if (entry.newSongCount > 0) parts.push(`${entry.newSongCount} new debuts`)
  return parts.join(' · ')
}

export default function RecapIndex() {
  const today = new Date()

  const { data: months, isLoading } = useQuery({
    queryKey: ['recap-index'],
    queryFn: getRecapIndex,
    staleTime: 5 * 60 * 1000,
  })

  const byYear: { year: number; entries: RecapIndexEntry[] }[] = []
  if (months) {
    for (const entry of months) {
      const group = byYear.find(g => g.year === entry.year)
      if (group) group.entries.push(entry)
      else byYear.push({ year: entry.year, entries: [entry] })
    }
  }

  return (
    <div className="space-y-8">
      <Helmet>
        <title>Monthly Recaps — Undercurrent</title>
        <meta name="description" content="A month-by-month breakdown of what 89.3 The Current played — top songs, top artists, new debuts, and play trends going back to 2005." />
        <meta property="og:title" content="Monthly Recaps — Undercurrent" />
        <meta property="og:description" content="A month-by-month breakdown of what 89.3 The Current played." />
        <meta property="og:url" content="https://theundercurrent.fm/recap" />
      </Helmet>
      <SearchBar />

      <div>
        <h1 className="text-3xl font-bold text-white">Monthly Recaps</h1>
        <p className="text-slate-400 mt-1">
          A month-by-month breakdown of what 89.3 The Current played — top songs, artists, and new debuts going back to 2005.
        </p>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div>
      )}

      {byYear.map(({ year, entries }) => (
        <div key={year}>
          <h2 className="text-lg font-semibold text-slate-400 mb-3">{year}</h2>
          <div className="space-y-2">
            {entries.map(entry => {
              const isCurrent = entry.year === today.getFullYear() && entry.month === today.getMonth() + 1
              return (
                <Link
                  key={entry.month}
                  to={recapPath(entry)}
                  className="flex items-center justify-between p-4 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-white font-semibold group-hover:text-blue-400 transition-colors">
                        {entry.monthName} {entry.year}
                      </span>
                      {isCurrent && (
                        <span className="text-xs bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded font-medium">
                          in progress
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500 text-sm mt-0.5">{briefDescription(entry)}</p>
                  </div>
                  <span className="text-blue-400 text-sm flex-shrink-0 ml-4 group-hover:translate-x-0.5 transition-transform">
                    Read →
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

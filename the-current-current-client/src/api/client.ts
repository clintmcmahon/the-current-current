import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export interface Song {
  songUlid: string
  title: string
  artist: string
  artistId?: string
  album?: string
  artUrl?: string
  spotifyId?: string
  duration?: string
  playCount: number
}

export interface Play {
  playId: number
  playedAt: string
  additionalText?: string
  song: {
    songUlid: string
    title: string
    artist: string
    artistId?: string
    album?: string
    artUrl?: string
    duration?: string
  }
}

export interface SongDetail extends Song {
  albumMbid?: string
  firstPlayed?: string
  lastPlayed?: string
  playsPerYear: { year: number; count: number }[]
}

export interface ArtistDetail {
  artist: string
  artistId: string
  totalPlays: number
  songCount: number
  songs: (Song & { lastPlayed?: string })[]
  playsPerYear: { year: number; count: number }[]
}

export interface Overview {
  totalPlays: number
  totalUniqueSongs: number
  totalUniqueArtists: number
  earliestPlay?: string
  latestPlay?: string
}

export interface PagedResult<T> {
  total: number
  page: number
  pageSize: number
  results: T[]
}

export interface AnnualRank {
  year: number
  plays: number
  rank: number
}

export interface TrendingSong {
  songUlid: string
  title: string
  artist: string
  artistId?: string
  album?: string
  artUrl?: string
  spotifyId?: string
  currentPlays: number
  priorPlays: number
  change: number
  pctChange: number | null
}

// Songs
export const searchSongs = (q: string, page = 1) =>
  api.get<PagedResult<Song>>('/songs/search', { params: { q, page } }).then(r => r.data)

export const getSong = (songUlid: string) =>
  api.get<SongDetail>(`/songs/${songUlid}`).then(r => r.data)

export const getSongBySlug = (artistSlug: string, titleSlug: string) =>
  api.get<SongDetail>(`/songs/slug/${artistSlug}/${titleSlug}`).then(r => r.data)

export const getSongPlays = (songUlid: string, page = 1) =>
  api.get<PagedResult<{ playId: number; playedAt: string; additionalText?: string }>>(`/songs/${songUlid}/plays`, { params: { page } }).then(r => r.data)

export const getSongFrequency = (songUlid: string) =>
  api.get<{
    byHour: { hour: number; count: number }[]
    byDayOfWeek: { day: number; count: number }[]
    byMonth: { year: number; month: number; count: number }[]
  }>(`/songs/${songUlid}/play-frequency`).then(r => r.data)

export const getSongAnnualRank = (songUlid: string) =>
  api.get<AnnualRank[]>(`/songs/${songUlid}/annual-rank`).then(r => r.data)

// Artists
export const searchArtists = (q: string, page = 1) =>
  api.get<PagedResult<{ artist: string; artistId: string; songCount: number; playCount: number }>>('/artists', { params: { q, page } }).then(r => r.data)

export const getArtist = (artistId: string) =>
  api.get<ArtistDetail>(`/artists/${artistId}`).then(r => r.data)

export const getArtistAnnualRank = (artistId: string) =>
  api.get<AnnualRank[]>(`/artists/${artistId}/annual-rank`).then(r => r.data)

// Plays
export const getPlaysByDate = (date: string) =>
  api.get<{ date: string; plays: Play[] }>('/plays', { params: { date } }).then(r => r.data)

export const getRecentPlays = (count = 10) =>
  api.get<Play[]>('/plays/recent', { params: { count } }).then(r => r.data)

// Stats
export const getOverview = () =>
  api.get<Overview>('/stats/overview').then(r => r.data)

export const getTopSongs = (days = 30, count = 25, year?: number) =>
  api.get<(Song & { lastPlayed: string })[]>('/stats/top-songs', { params: { days, count, ...(year ? { year } : {}) } }).then(r => r.data)

export const getTopArtists = (days = 30, count = 25, year?: number) =>
  api.get<{ artist: string; artistId: string; playCount: number; uniqueSongs: number }[]>('/stats/top-artists', { params: { days, count, ...(year ? { year } : {}) } }).then(r => r.data)

export const getByHour = (days = 0, year?: number) =>
  api.get<{ hour: number; count: number }[]>('/stats/by-hour', { params: { days, ...(year ? { year } : {}) } }).then(r => r.data)

export const getByDayOfWeek = (days = 0, year?: number) =>
  api.get<{ day: number; count: number }[]>('/stats/by-day-of-week', { params: { days, ...(year ? { year } : {}) } }).then(r => r.data)

export const getTrending = (count = 15) =>
  api.get<{ risers: TrendingSong[]; fallers: TrendingSong[] }>('/stats/trending', { params: { count } }).then(r => r.data)

export const getIngestionStatus = () =>
  api.get<{ isRunning: boolean; isComplete: boolean; totalDays: number; processedDays: number; currentDate?: string; progressPercent: number }>('/ingestion/status').then(r => r.data)

export interface HistoryPlay {
  playId: number
  playedAt: string
  song: { songUlid: string; title: string; artist: string; artistId?: string; album?: string; artUrl?: string; spotifyId?: string }
}

export interface VaultSong {
  songUlid: string
  title: string
  artist: string
  artistId?: string
  album?: string
  artUrl?: string
  lastPlayed: string
  totalPlays: number
  peakYear?: number
  peakYearPlays?: number
  yearsAbsent?: number
}

export interface NewRotationSong {
  songUlid: string
  title: string
  artist: string
  artistId?: string
  album?: string
  artUrl?: string
  spotifyId?: string
  firstPlayed: string
  playCount: number
}

export const getOnThisDay = (count = 8) =>
  api.get<HistoryPlay[]>('/stats/on-this-day', { params: { count } }).then(r => r.data)

export const getNewToRotation = (days = 30, count = 10) =>
  api.get<NewRotationSong[]>('/stats/new-to-rotation', { params: { days, count } }).then(r => r.data)

export const getTheVault = (count = 8) =>
  api.get<VaultSong[]>('/stats/the-vault', { params: { count } }).then(r => r.data)

export interface CatalogYear {
  year: number
  totalPlays: number
  uniqueSongs: number
  playsPerSong: number
}

export const getCatalogByYear = () =>
  api.get<CatalogYear[]>('/stats/catalog-by-year').then(r => r.data)

export const getNewArtistsByYear = () =>
  api.get<{ year: number; count: number }[]>('/stats/new-artists-by-year').then(r => r.data)

export interface MonthlyRecapSong {
  songUlid: string
  title: string
  artist: string
  artistId?: string
  album?: string
  artUrl?: string
  playCount: number
}

export interface MonthlyRecap {
  year: number
  month: number
  monthName: string
  totalPlays: number
  priorMonthPlays: number
  uniqueSongs: number
  uniqueArtists: number
  newSongCount: number
  topSongs: MonthlyRecapSong[]
  topArtists: { artist: string; artistId: string; playCount: number; uniqueSongs: number }[]
  playsPerDay: { year: number; month: number; day: number; count: number }[]
  newToRotation: MonthlyRecapSong[]
}

export interface RecapIndexEntry {
  year: number
  month: number
  monthName: string
  totalPlays: number
  uniqueSongs: number
  newSongCount: number
}

export const getRecapIndex = () =>
  api.get<RecapIndexEntry[]>('/stats/recap-index').then(r => r.data)

export const getMonthlyRecap = (year?: number, month?: number) =>
  api.get<MonthlyRecap>('/stats/monthly-recap', {
    params: { ...(year ? { year } : {}), ...(month ? { month } : {}) }
  }).then(r => r.data)

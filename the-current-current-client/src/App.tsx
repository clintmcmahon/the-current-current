import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import Layout from './components/Layout'
import Home from './pages/Home'
import Search from './pages/Search'
import SongDetail from './pages/SongDetail'
import ArtistDetail from './pages/ArtistDetail'
import Browse from './pages/Browse'
import Stats from './pages/Stats'
import About from './pages/About'
import MonthlyRecap from './pages/MonthlyRecap'
import RecapIndex from './pages/RecapIndex'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, retry: 1 },
  },
})

export default function App() {
  return (
    <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<Search />} />
            <Route path="/songs/:artistSlug/:titleSlug" element={<SongDetail />} />
            <Route path="/songs/:songUlid" element={<SongDetail />} />
            <Route path="/artists/:artistSlug" element={<ArtistDetail />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/about" element={<About />} />
            <Route path="/recap" element={<RecapIndex />} />
            <Route path="/recap/:year/:month" element={<MonthlyRecap />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </QueryClientProvider>
    </HelmetProvider>
  )
}

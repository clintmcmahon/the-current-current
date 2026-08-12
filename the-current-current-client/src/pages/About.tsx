import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'

export default function About() {
  return (
    <div className="max-w-2xl mx-auto space-y-12 py-4">
      <Helmet>
        <title>About — The Undercurrent</title>
        <meta name="description" content="Undercurrent is a fan-built analytics site tracking every song played on 89.3 The Current since the station's first broadcast on December 22, 2005." />
        <meta property="og:title" content="About — Undercurrent" />
        <meta property="og:description" content="Undercurrent is a fan-built analytics site tracking every song played on 89.3 The Current since the station's first broadcast on December 22, 2005." />
        <meta property="og:url" content="https://theundercurrent.fm/about" />
      </Helmet>

      {/* Hero */}
      <div className="space-y-4">
        <h1 className="text-3xl font-bold text-white">About This Site</h1>
        <p className="text-lg text-slate-300 leading-relaxed">
          The Undercurrent tracks all the songs{' '}
          <a href="https://www.thecurrent.org" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300">
            89.3 The Current
          </a>
          {' '}has played since December 22, 2005.
        </p>
        <p className="text-slate-400 leading-relaxed">
          So far we have cataloged more than two million plays and thousands of artists. It's a searchable index full of all songs Minnesota Public
          Radio chose to put on the air. 
        </p>
      </div>

      {/* Origin story */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-white">Where the Idea Came From</h2>
        <p className="text-slate-400 leading-relaxed">
          This project started because of a little website called {' '}
          <span className="text-slate-200">kexplorer.com</span>, a fan project built around{' '}
          <a href="https://www.kexp.org" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300">KEXP</a>
          {' '}in Seattle. kexplorer let listeners pull up all the numbers behind the music like what
          gets played the most, which artists peaked in which years and how the station's rotation shifts over
          time.
        </p>
        <p className="text-slate-400 leading-relaxed">
          That website isn't running anymore, but that data is pretty cool looking at, so I created this new site. Independent Radio stations make programming decisions
          every single day and those choices, stacked up over years, produce an interesting record of music culture
          that no streaming platform can compete with. People powered music. 
        </p>
        <p className="text-slate-400 leading-relaxed">
          The Current has been doing that work since 2005 and this is what all that looks like.
        </p>
      </div>

      {/* What you can do */}
      <div className="space-y-5">
        <h2 className="text-xl font-semibold text-white">What You Can Explore</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            {
              title: 'Two Decades of Plays',
              body: 'Every song played on The Current since December 22, 2005.',
              to: '/browse',
              cta: 'Browse by date →'
            },
            {
              title: 'What\'s Hot Right Now',
              body: 'Which songs lead the rotation this month, this year or any year going back to 2005.',
              to: '/stats',
              cta: 'See the stats →'
            },
            {
              title: 'Artist Careers',
              body: 'Watch how The Current\'s relationship with an artist shifts over time: peak years, best rank and how often each song got spun.',
              to: '/search',
              cta: 'Search an artist →'
            },
            {
              title: 'The Shape of the Catalog',
              body: 'Some years the station played wide. Others, deep. The data shows a personality you wouldn\'t expect from the numbers alone.',
              to: '/stats',
              cta: 'See the chart →'
            },
          ].map(({ title, body, to, cta }) => (
            <div key={title} className="bg-slate-800 rounded-lg p-4 space-y-2">
              <h3 className="text-sm font-semibold text-white">{title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{body}</p>
              <Link to={to} className="text-xs text-blue-400 hover:text-blue-300">{cta}</Link>
            </div>
          ))}
        </div>
      </div>

      {/* Spirit */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-white">Why Public Radio Data Is Different</h2>
        <p className="text-slate-400 leading-relaxed">
          Commercial radio playlists get tested before songs air. Rotations repeat and machines pick the songs. The goal is reach
          and the math shows it. Public radio works from a different premise: programmers pick music
          because they believe in it and want to hear that music.
        </p>
        <p className="text-slate-400 leading-relaxed">
          When you look at the data, you're not reading what an algorithm cleared as safe but instead what a
          group of people with strong opinions about music thought was worth playing.
        </p>
        <p className="text-slate-400 leading-relaxed">
          There's more of that than there are of indie radio stations. It is worth taking a look at all the data.
        </p>
      </div>

      {/* Disclaimer */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 space-y-3">
        <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide">A note on accuracy and affiliation</p>
        <p className="text-slate-400 text-sm leading-relaxed">
          The Undercurrent is an independent fan project with no affiliation with 89.3 The Current,
          Minnesota Public Radio, or American Public Media. It is not endorsed by, sponsored by,
          or connected to any of those organizations in any way.
        </p>
        <p className="text-slate-400 text-sm leading-relaxed">
          The data shown here is not a guaranteed accurate record of what actually aired. Errors
          happen in the source data, in the ingestion process, and at plenty of points in between.
          This site is built out of curiosity, not as an official archive. Please do not take any
          of it seriously.
        </p>
        <p className="text-slate-400 text-sm leading-relaxed">
          And if anyone at The Current, Minnesota Public Radio, or American Public Media would
          rather this site didn't exist, email{' '}
          <a href="mailto:hello@theundercurrent.fm" className="text-blue-400 hover:text-blue-300">
            hello@theundercurrent.fm
          </a>
          {' '}and I'll take it down. No argument needed.
        </p>
      </div>

      {/* Support CTA */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 space-y-3">
        <p className="text-white font-semibold">This site only exists because The Current does.</p>
        <p className="text-slate-400 text-sm leading-relaxed">
          The Current runs on listener support. If a song you love found you because someone at
          89.3 FM decided to play it, consider sending them something. They produce the data.
          We just look at it.
        </p>
        <a
          href="https://support.mpr.org/current-web"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-colors"
        >
          <span>♪</span>
          <span>Support The Current</span>
        </a>
      </div>

      {/* Built by */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-white">Built By</h2>
        <p className="text-slate-400 leading-relaxed">
          The Undercurrent is built and maintained by one person who likes radio and data a little
          too much. Questions, corrections, feature ideas, or anything else you'd like to talk
          about, send it over.
        </p>
        <a
          href="mailto:hello@theundercurrent.fm"
          className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300"
        >
          <span>✉</span>
          <span>hello@theundercurrent.fm</span>
        </a>
      </div>

    </div>
  )
}

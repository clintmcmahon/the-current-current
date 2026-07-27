using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class StatsController(AppDbContext db, IMemoryCache cache) : ControllerBase
{
    // Past years are immutable; current year and all-time change daily.
    private static TimeSpan? CacheTtl(int? year, int days)
    {
        int currentYear = DateTime.Now.Year;
        if (year.HasValue && year.Value < currentYear) return TimeSpan.FromHours(24);
        if (year.HasValue || days == 0) return TimeSpan.FromMinutes(30);
        return null;
    }

    [HttpGet("top-songs")]
    public async Task<IActionResult> TopSongs([FromQuery] int days = 30, [FromQuery] int? year = null, [FromQuery] int count = 25)
    {
        count = Math.Clamp(count, 1, 100);

        var ttl = CacheTtl(year, days);
        var key = $"top-songs:{year}:{days}:{count}";
        if (ttl.HasValue && cache.TryGetValue(key, out var cached)) return Ok(cached);

        var query = db.Plays.AsQueryable();
        if (year.HasValue)
            query = query.Where(p => p.PlayedAt.Year == year.Value);
        else if (days > 0)
            query = query.Where(p => p.PlayedAt >= DateTimeOffset.Now.AddDays(-days));

        var results = await query
            .GroupBy(p => p.SongId)
            .Select(g => new
            {
                SongId = g.Key,
                PlayCount = g.Count(),
                LastPlayed = g.Max(p => p.PlayedAt)
            })
            .OrderByDescending(g => g.PlayCount)
            .Take(count)
            .Join(db.Songs, g => g.SongId, s => s.SongId, (g, s) => new
            {
                s.SongUlid,
                s.Title,
                s.Artist,
                s.ArtistId,
                s.Album,
                s.ArtUrl,
                s.SpotifyId,
                g.PlayCount,
                g.LastPlayed
            })
            .ToListAsync();

        if (ttl.HasValue) cache.Set(key, results, ttl.Value);
        return Ok(results);
    }

    [HttpGet("top-artists")]
    public async Task<IActionResult> TopArtists([FromQuery] int days = 30, [FromQuery] int? year = null, [FromQuery] int count = 25)
    {
        count = Math.Clamp(count, 1, 100);

        var ttl = CacheTtl(year, days);
        var key = $"top-artists:{year}:{days}:{count}";
        if (ttl.HasValue && cache.TryGetValue(key, out var cached)) return Ok(cached);

        var query = db.Plays.AsQueryable();
        if (year.HasValue)
            query = query.Where(p => p.PlayedAt.Year == year.Value);
        else if (days > 0)
            query = query.Where(p => p.PlayedAt >= DateTimeOffset.Now.AddDays(-days));

        var results = await query
            .GroupBy(p => new { p.Song.Artist, p.Song.ArtistId })
            .Select(g => new
            {
                g.Key.Artist,
                g.Key.ArtistId,
                PlayCount = g.Count(),
                UniqueSongs = g.Select(p => p.SongId).Distinct().Count()
            })
            .OrderByDescending(g => g.PlayCount)
            .Take(count)
            .ToListAsync();

        if (ttl.HasValue) cache.Set(key, results, ttl.Value);
        return Ok(results);
    }

    [HttpGet("by-hour")]
    public async Task<IActionResult> ByHour([FromQuery] int days = 0, [FromQuery] int? year = null)
    {
        var ttl = CacheTtl(year, days);
        var key = $"by-hour:{year}:{days}";
        if (ttl.HasValue && cache.TryGetValue(key, out var cached)) return Ok(cached);

        var query = db.Plays.AsQueryable();
        if (year.HasValue)
            query = query.Where(p => p.PlayedAt.Year == year.Value);
        else if (days > 0)
            query = query.Where(p => p.PlayedAt >= DateTimeOffset.Now.AddDays(-days));

        var results = await query
            .GroupBy(p => p.PlayedAt.Hour)
            .Select(g => new { Hour = g.Key, Count = g.Count() })
            .OrderBy(g => g.Hour)
            .ToListAsync();

        if (ttl.HasValue) cache.Set(key, results, ttl.Value);
        return Ok(results);
    }

    [HttpGet("by-day-of-week")]
    public async Task<IActionResult> ByDayOfWeek([FromQuery] int days = 0, [FromQuery] int? year = null)
    {
        var ttl = CacheTtl(year, days);
        var key = $"by-day:{year}:{days}";
        if (ttl.HasValue && cache.TryGetValue(key, out var cached)) return Ok(cached);

        var query = db.Plays.AsQueryable();
        if (year.HasValue)
            query = query.Where(p => p.PlayedAt.Year == year.Value);
        else if (days > 0)
            query = query.Where(p => p.PlayedAt >= DateTimeOffset.Now.AddDays(-days));

        var results = await query
            .GroupBy(p => p.PlayedAt.DayOfWeek)
            .Select(g => new { Day = g.Key, Count = g.Count() })
            .OrderBy(g => g.Day)
            .ToListAsync();

        if (ttl.HasValue) cache.Set(key, results, ttl.Value);
        return Ok(results);
    }

    [HttpGet("on-this-day")]
    public async Task<IActionResult> OnThisDay([FromQuery] int count = 8)
    {
        var today = DateTime.Now;

        // Group by year in the DB to get one representative play per past year
        var yearFirstTimes = await db.Plays
            .Where(p => p.PlayedAt.Month == today.Month
                     && p.PlayedAt.Day == today.Day
                     && p.PlayedAt.Year < today.Year)
            .GroupBy(p => p.PlayedAt.Year)
            .Select(g => g.Min(p => p.PlayedAt))
            .OrderByDescending(t => t)
            .Take(count)
            .ToListAsync();

        var byYear = await db.Plays
            .Where(p => yearFirstTimes.Contains(p.PlayedAt))
            .Select(p => new { p.PlayId, p.PlayedAt, p.SongId })
            .ToListAsync();

        var songIds = byYear.Select(p => p.SongId).Distinct().ToList();
        var songs = await db.Songs
            .Where(s => songIds.Contains(s.SongId))
            .ToDictionaryAsync(s => s.SongId);

        var results = byYear
            .Where(p => songs.ContainsKey(p.SongId))
            .Select(p => new
            {
                p.PlayId,
                p.PlayedAt,
                Song = new
                {
                    songs[p.SongId].SongUlid,
                    songs[p.SongId].Title,
                    songs[p.SongId].Artist,
                    songs[p.SongId].ArtistId,
                    songs[p.SongId].Album,
                    songs[p.SongId].ArtUrl,
                    songs[p.SongId].SpotifyId
                }
            })
            .ToList();

        return Ok(results);
    }

    [HttpGet("new-to-rotation")]
    public async Task<IActionResult> NewToRotation([FromQuery] int days = 30, [FromQuery] int count = 10, [FromQuery] int minPlays = 2)
    {
        var key = $"new-to-rotation-v3:{days}:{count}:{minPlays}";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var since = DateTimeOffset.Now.AddDays(-days);

        // Step 1: find songs whose first play ever is within the window
        var trulyNewIds = await db.Plays
            .GroupBy(p => p.SongId)
            .Where(g => g.Min(p => p.PlayedAt) >= since)
            .Select(g => g.Key)
            .ToListAsync();

        // Step 2: count only plays within the window so the number matches trending
        var newSongIds = await db.Plays
            .Where(p => trulyNewIds.Contains(p.SongId) && p.PlayedAt >= since)
            .GroupBy(p => p.SongId)
            .Select(g => new
            {
                SongId = g.Key,
                FirstPlayed = g.Min(p => p.PlayedAt),
                PlayCount = g.Count()
            })
            .Where(g => g.PlayCount >= minPlays)
            .OrderByDescending(g => g.PlayCount)
            .Take(count)
            .ToListAsync();

        var songIds = newSongIds.Select(g => g.SongId).ToList();
        var songs = await db.Songs
            .Where(s => songIds.Contains(s.SongId))
            .ToDictionaryAsync(s => s.SongId);

        var results = newSongIds
            .Where(g => songs.ContainsKey(g.SongId))
            .Select(g => new
            {
                songs[g.SongId].SongUlid,
                songs[g.SongId].Title,
                songs[g.SongId].Artist,
                songs[g.SongId].ArtistId,
                songs[g.SongId].Album,
                songs[g.SongId].ArtUrl,
                songs[g.SongId].SpotifyId,
                g.FirstPlayed,
                g.PlayCount
            })
            .ToList();

        cache.Set(key, results, TimeSpan.FromMinutes(30));
        return Ok(results);
    }

    [HttpGet("the-vault")]
    public async Task<IActionResult> TheVault([FromQuery] int count = 8)
    {
        var key = $"the-vault:{count}";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var cutoff = DateTimeOffset.Now.AddYears(-2);
        const int minPlays = 10;

        // Step 1: songs that have gone cold, pre-filtered by play count
        var candidates = await db.Plays
            .GroupBy(p => p.SongId)
            .Where(g => g.Count() >= minPlays && g.Max(p => p.PlayedAt) < cutoff)
            .Select(g => new
            {
                SongId = g.Key,
                LastPlayed = g.Max(p => p.PlayedAt),
                TotalPlays = g.Count(),
            })
            .OrderByDescending(g => g.TotalPlays)
            .Take(500)
            .ToListAsync();

        if (candidates.Count == 0) return Ok(new List<object>());

        // Step 2: peak year plays for each candidate
        var songIds = candidates.Select(c => c.SongId).ToList();

        var yearCounts = await db.Plays
            .Where(p => songIds.Contains(p.SongId))
            .GroupBy(p => new { p.SongId, Year = p.PlayedAt.Year })
            .Select(g => new { g.Key.SongId, g.Key.Year, Count = g.Count() })
            .ToListAsync();

        var peakByTrack = yearCounts
            .GroupBy(p => p.SongId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(p => p.Count).First());

        // Step 3: score = totalPlays × yearsAbsent, take top N
        var now = DateTimeOffset.Now;

        var results = candidates
            .Select(c =>
            {
                var yearsAbsent = (now - c.LastPlayed).TotalDays / 365.25;
                var peak = peakByTrack.TryGetValue(c.SongId, out var p) ? p : null;
                return new
                {
                    c.SongId,
                    c.LastPlayed,
                    c.TotalPlays,
                    PeakYear = peak?.Year,
                    PeakYearPlays = peak?.Count ?? 0,
                    YearsAbsent = (int)Math.Floor(yearsAbsent),
                    Score = c.TotalPlays * yearsAbsent
                };
            })
            .OrderByDescending(c => c.Score)
            .Take(count)
            .ToList();

        var topIds = results.Select(c => c.SongId).ToList();
        var songs = await db.Songs
            .Where(s => topIds.Contains(s.SongId))
            .ToDictionaryAsync(s => s.SongId);

        var output = results
            .Where(c => songs.ContainsKey(c.SongId))
            .Select(c => new
            {
                songs[c.SongId].SongUlid,
                songs[c.SongId].Title,
                songs[c.SongId].Artist,
                songs[c.SongId].ArtistId,
                songs[c.SongId].Album,
                songs[c.SongId].ArtUrl,
                c.LastPlayed,
                c.TotalPlays,
                c.PeakYear,
                c.PeakYearPlays,
                c.YearsAbsent
            })
            .ToList();

        cache.Set(key, output, TimeSpan.FromHours(24));
        return Ok(output);
    }

    [HttpGet("trending")]
    public async Task<IActionResult> Trending([FromQuery] int count = 15)
    {
        count = Math.Clamp(count, 1, 50);
        var now = DateTimeOffset.Now;
        var monthAgo = now.AddDays(-30);
        var twoMonthsAgo = now.AddDays(-60);

        var current = await db.Plays
            .Where(p => p.PlayedAt >= monthAgo)
            .GroupBy(p => p.SongId)
            .Select(g => new { SongId = g.Key, Plays = g.Count() })
            .ToListAsync();

        var prior = await db.Plays
            .Where(p => p.PlayedAt >= twoMonthsAgo && p.PlayedAt < monthAgo)
            .GroupBy(p => p.SongId)
            .Select(g => new { SongId = g.Key, Plays = g.Count() })
            .ToDictionaryAsync(g => g.SongId, g => g.Plays);

        var combined = current
            .Select(c => new
            {
                c.SongId,
                CurrentPlays = c.Plays,
                PriorPlays = prior.GetValueOrDefault(c.SongId, 0),
                Change = c.Plays - prior.GetValueOrDefault(c.SongId, 0),
            })
            .Where(x => x.Change != 0)
            .ToList();

        var riserIds = combined.OrderByDescending(x => x.Change).Take(count).Select(x => x.SongId).ToList();
        var fallerIds = combined
            .Where(x => x.PriorPlays > 0)
            .OrderBy(x => x.Change)
            .Take(count)
            .Select(x => x.SongId)
            .ToList();

        var allIds = riserIds.Union(fallerIds).ToList();
        var songs = await db.Songs
            .Where(s => allIds.Contains(s.SongId))
            .ToDictionaryAsync(s => s.SongId);

        var lookup = combined.ToDictionary(x => x.SongId);

        var risers = riserIds
            .Where(id => songs.ContainsKey(id))
            .Select(id => new
            {
                songs[id].SongUlid,
                songs[id].Title,
                songs[id].Artist,
                songs[id].ArtistId,
                songs[id].Album,
                songs[id].ArtUrl,
                songs[id].SpotifyId,
                lookup[id].CurrentPlays,
                lookup[id].PriorPlays,
                lookup[id].Change,
                PctChange = lookup[id].PriorPlays == 0 ? (double?)null : Math.Round((double)lookup[id].Change / lookup[id].PriorPlays * 100, 0)
            }).ToList();

        var fallers = fallerIds
            .Where(id => songs.ContainsKey(id))
            .Select(id => new
            {
                songs[id].SongUlid,
                songs[id].Title,
                songs[id].Artist,
                songs[id].ArtistId,
                songs[id].Album,
                songs[id].ArtUrl,
                songs[id].SpotifyId,
                lookup[id].CurrentPlays,
                lookup[id].PriorPlays,
                lookup[id].Change,
                PctChange = lookup[id].PriorPlays == 0 ? (double?)null : Math.Round((double)lookup[id].Change / lookup[id].PriorPlays * 100, 0)
            }).ToList();

        return Ok(new { risers, fallers });
    }

    [HttpGet("new-artists-by-year")]
    public async Task<IActionResult> NewArtistsByYear()
    {
        const string key = "new-artists-by-year";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var results = await db.Database.SqlQuery<YearCountRow>($"""
            SELECT Year, COUNT(*) AS Count
            FROM (
                SELECT s.ArtistId, YEAR(MIN(p.PlayedAt)) AS Year
                FROM Songs s
                INNER JOIN Plays p ON s.SongId = p.SongId
                WHERE s.ArtistId IS NOT NULL
                GROUP BY s.ArtistId
            ) AS FirstYears
            GROUP BY Year
            ORDER BY Year
            """).ToListAsync();

        cache.Set(key, results, TimeSpan.FromHours(24));
        return Ok(results);
    }

    [HttpGet("recap-index")]
    public async Task<IActionResult> RecapIndex()
    {
        const string key = "recap-index";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var monthStats = await db.Plays
            .GroupBy(p => new { p.PlayedAt.Year, p.PlayedAt.Month })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                TotalPlays = g.Count(),
                UniqueSongs = g.Select(p => p.SongId).Distinct().Count()
            })
            .OrderByDescending(g => g.Year).ThenByDescending(g => g.Month)
            .ToListAsync();

        // First-ever play per song, grouped by month — gives new debuts per month
        var firstPlays = await db.Plays
            .GroupBy(p => p.SongId)
            .Select(g => g.Min(p => p.PlayedAt))
            .ToListAsync();

        var newByMonth = firstPlays
            .GroupBy(t => new { t.Year, t.Month })
            .ToDictionary(g => (g.Key.Year, g.Key.Month), g => g.Count());

        var result = monthStats.Select(m => new
        {
            m.Year,
            m.Month,
            MonthName = new DateTime(m.Year, m.Month, 1).ToString("MMMM"),
            m.TotalPlays,
            m.UniqueSongs,
            NewSongCount = newByMonth.TryGetValue((m.Year, m.Month), out var n) ? n : 0
        }).ToList();

        cache.Set(key, result, TimeSpan.FromMinutes(30));
        return Ok(result);
    }

    [HttpGet("monthly-recap")]
    public async Task<IActionResult> MonthlyRecap([FromQuery] int? year = null, [FromQuery] int? month = null)
    {
        var now = DateTime.Now;
        var recapYear = year ?? (now.Month == 1 ? now.Year - 1 : now.Year);
        var recapMonth = month ?? (now.Month == 1 ? 12 : now.Month - 1);
        recapMonth = Math.Clamp(recapMonth, 1, 12);

        var key = $"monthly-recap:{recapYear}:{recapMonth}";
        bool isPastMonth = recapYear < now.Year || (recapYear == now.Year && recapMonth < now.Month);
        var cacheTtl = isPastMonth ? TimeSpan.FromHours(24) : TimeSpan.FromMinutes(5);
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var monthStart = new DateTimeOffset(recapYear, recapMonth, 1, 0, 0, 0, TimeSpan.Zero);
        var monthEnd = monthStart.AddMonths(1);
        var priorStart = monthStart.AddMonths(-1);

        var totalPlays = await db.Plays
            .Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .CountAsync();

        var priorMonthPlays = await db.Plays
            .Where(p => p.PlayedAt >= priorStart && p.PlayedAt < monthStart)
            .CountAsync();

        var uniqueSongs = await db.Plays
            .Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .Select(p => p.SongId)
            .Distinct()
            .CountAsync();

        var uniqueArtists = await db.Plays
            .Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .Select(p => p.Song.ArtistId)
            .Where(id => id != null)
            .Distinct()
            .CountAsync();

        var newSongCount = await db.Plays
            .GroupBy(p => p.SongId)
            .Select(g => g.Min(p => p.PlayedAt))
            .Where(t => t >= monthStart && t < monthEnd)
            .CountAsync();

        var topSongs = await db.Plays
            .Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .GroupBy(p => p.SongId)
            .Select(g => new { SongId = g.Key, PlayCount = g.Count() })
            .OrderByDescending(g => g.PlayCount)
            .Take(10)
            .Join(db.Songs, g => g.SongId, s => s.SongId, (g, s) => new {
                s.SongUlid, s.Title, s.Artist, s.ArtistId, s.Album, s.ArtUrl, g.PlayCount
            })
            .ToListAsync();

        var topArtists = await db.Plays
            .Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .GroupBy(p => new { p.Song.Artist, p.Song.ArtistId })
            .Select(g => new {
                g.Key.Artist,
                g.Key.ArtistId,
                PlayCount = g.Count(),
                UniqueSongs = g.Select(p => p.SongId).Distinct().Count()
            })
            .OrderByDescending(g => g.PlayCount)
            .Take(10)
            .ToListAsync();

        var playsPerDay = await db.Plays
            .Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .GroupBy(p => new { p.PlayedAt.Year, p.PlayedAt.Month, p.PlayedAt.Day })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Day, Count = g.Count() })
            .OrderBy(g => g.Year).ThenBy(g => g.Month).ThenBy(g => g.Day)
            .ToListAsync();

        var trulyNewIds = await db.Plays
            .GroupBy(p => p.SongId)
            .Select(g => new { SongId = g.Key, FirstPlayed = g.Min(p => p.PlayedAt) })
            .Where(g => g.FirstPlayed >= monthStart && g.FirstPlayed < monthEnd)
            .Select(g => g.SongId)
            .ToListAsync();

        var newRotData = await db.Plays
            .Where(p => trulyNewIds.Contains(p.SongId) && p.PlayedAt >= monthStart && p.PlayedAt < monthEnd)
            .GroupBy(p => p.SongId)
            .Select(g => new { SongId = g.Key, PlayCount = g.Count() })
            .OrderByDescending(g => g.PlayCount)
            .Take(5)
            .ToListAsync();

        var newRotIds = newRotData.Select(g => g.SongId).ToList();
        var newRotSongs = await db.Songs
            .Where(s => newRotIds.Contains(s.SongId))
            .ToDictionaryAsync(s => s.SongId);

        var newToRotation = newRotData
            .Where(g => newRotSongs.ContainsKey(g.SongId))
            .Select(g => new {
                newRotSongs[g.SongId].SongUlid,
                newRotSongs[g.SongId].Title,
                newRotSongs[g.SongId].Artist,
                newRotSongs[g.SongId].ArtistId,
                newRotSongs[g.SongId].Album,
                newRotSongs[g.SongId].ArtUrl,
                g.PlayCount
            })
            .ToList();

        var result = new {
            Year = recapYear,
            Month = recapMonth,
            MonthName = new DateTime(recapYear, recapMonth, 1).ToString("MMMM"),
            TotalPlays = totalPlays,
            PriorMonthPlays = priorMonthPlays,
            UniqueSongs = uniqueSongs,
            UniqueArtists = uniqueArtists,
            NewSongCount = newSongCount,
            TopSongs = topSongs,
            TopArtists = topArtists,
            PlaysPerDay = playsPerDay,
            NewToRotation = newToRotation
        };

        cache.Set(key, result, cacheTtl);
        return Ok(result);
    }

    [HttpGet("catalog-by-year")]
    public async Task<IActionResult> CatalogByYear()
    {
        const string key = "catalog-by-year";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var results = await db.Plays
            .GroupBy(p => p.PlayedAt.Year)
            .Select(g => new
            {
                Year = g.Key,
                TotalPlays = g.Count(),
                UniqueSongs = g.Select(p => p.SongId).Distinct().Count(),
            })
            .OrderBy(g => g.Year)
            .ToListAsync();

        var withRatio = results.Select(r => new
        {
            r.Year,
            r.TotalPlays,
            r.UniqueSongs,
            PlaysPerSong = r.UniqueSongs == 0 ? 0 : Math.Round((double)r.TotalPlays / r.UniqueSongs, 1)
        }).ToList();

        cache.Set(key, withRatio, TimeSpan.FromMinutes(30));
        return Ok(withRatio);
    }

    [HttpGet("overview")]
    public async Task<IActionResult> Overview()
    {
        const string key = "overview";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var totalPlays = await db.Plays.CountAsync();
        var totalSongs = await db.Songs.CountAsync();
        var totalArtists = await db.Songs.Select(s => s.Artist).Distinct().CountAsync();
        var earliest = await db.Plays.MinAsync(p => (DateTimeOffset?)p.PlayedAt);
        var latest = await db.Plays.MaxAsync(p => (DateTimeOffset?)p.PlayedAt);

        var result = new
        {
            TotalPlays = totalPlays,
            TotalUniqueSongs = totalSongs,
            TotalUniqueArtists = totalArtists,
            EarliestPlay = earliest,
            LatestPlay = latest
        };

        cache.Set(key, result, TimeSpan.FromMinutes(30));
        return Ok(result);
    }
}

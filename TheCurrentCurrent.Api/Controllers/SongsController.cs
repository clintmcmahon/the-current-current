using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SongsController(AppDbContext db, IMemoryCache cache) : ControllerBase
{
    private static string ToFullTextTerm(string term) =>
        new string(term.Where(c => !"+-><()~*\"@".Contains(c)).ToArray()).Trim();

    private static string Slugify(string s)
    {
        var normalized = s.Normalize(System.Text.NormalizationForm.FormD);
        var sb = new System.Text.StringBuilder();
        foreach (var c in normalized)
            if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark)
                sb.Append(c);
        return System.Text.RegularExpressions.Regex.Replace(sb.ToString().ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
    }

    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        if (string.IsNullOrWhiteSpace(q)) return BadRequest("Query required");

        var term = q.Trim();

        var baseQuery = term.Length >= 3
            ? db.Songs.Where(s => EF.Functions.Match(new[] { s.Title, s.Artist }, $"{ToFullTextTerm(term)}*", MySqlMatchSearchMode.Boolean) > 0)
            : db.Songs.Where(s => EF.Functions.Like(s.Title, $"%{term}%") || EF.Functions.Like(s.Artist, $"%{term}%"));

        var total = await baseQuery.CountAsync();
        var results = await baseQuery
            .Select(s => new
            {
                s.SongUlid,
                s.Title,
                s.Artist,
                s.ArtistId,
                s.Album,
                s.ArtUrl,
                s.SpotifyId,
                PlayCount = s.Plays.Count
            })
            .OrderByDescending(s => s.PlayCount)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return Ok(new { total, page, pageSize, results });
    }

    [HttpGet("slug/{artistSlug}/{titleSlug}")]
    public async Task<IActionResult> GetSongBySlug(string artistSlug, string titleSlug)
    {
        var cacheKey = $"song-slug:{artistSlug}:{titleSlug}";
        if (!cache.TryGetValue(cacheKey, out string? songUlid))
        {
            var all = await db.Songs
                .Select(s => new { s.SongUlid, s.Title, s.Artist })
                .ToListAsync();

            var match = all.FirstOrDefault(s =>
                Slugify(s.Artist) == artistSlug && Slugify(s.Title) == titleSlug);

            if (match == null) return NotFound();
            songUlid = match.SongUlid;
            cache.Set(cacheKey, songUlid, TimeSpan.FromHours(1));
        }

        return await GetSong(songUlid!);
    }

    [HttpGet("{songUlid}")]
    public async Task<IActionResult> GetSong(string songUlid)
    {
        var song = await db.Songs
            .Where(s => s.SongUlid == songUlid)
            .Select(s => new
            {
                s.SongId,
                s.SongUlid,
                s.Title,
                s.Artist,
                s.ArtistId,
                s.Album,
                s.AlbumMbid,
                s.ArtUrl,
                s.SpotifyId,
                s.Duration,
                PlayCount = s.Plays.Count,
                FirstPlayed = s.Plays.Min(p => (DateTimeOffset?)p.PlayedAt),
                LastPlayed = s.Plays.Max(p => (DateTimeOffset?)p.PlayedAt),
            })
            .FirstOrDefaultAsync();

        if (song is null) return NotFound();

        var playsPerYear = await db.Plays
            .Where(p => p.SongId == song.SongId)
            .GroupBy(p => p.PlayedAt.Year)
            .Select(g => new { Year = g.Key, Count = g.Count() })
            .OrderBy(g => g.Year)
            .ToListAsync();

        return Ok(new
        {
            song.SongUlid,
            song.Title,
            song.Artist,
            song.ArtistId,
            song.Album,
            song.AlbumMbid,
            song.ArtUrl,
            song.SpotifyId,
            song.Duration,
            song.PlayCount,
            song.FirstPlayed,
            song.LastPlayed,
            PlaysPerYear = playsPerYear
        });
    }

    [HttpGet("{songUlid}/plays")]
    public async Task<IActionResult> GetPlays(string songUlid, [FromQuery] int page = 1, [FromQuery] int pageSize = 50)
    {
        var songId = await db.Songs.Where(s => s.SongUlid == songUlid).Select(s => (int?)s.SongId).FirstOrDefaultAsync();
        if (songId is null) return NotFound();

        var query = db.Plays
            .Where(p => p.SongId == songId)
            .OrderByDescending(p => p.PlayedAt)
            .Select(p => new { p.PlayId, p.PlayedAt, p.AdditionalText });

        var total = await query.CountAsync();
        var results = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return Ok(new { total, page, pageSize, results });
    }

    [HttpGet("{songUlid}/annual-rank")]
    public async Task<IActionResult> GetAnnualRank(string songUlid)
    {
        var key = $"song-annual-rank:{songUlid}";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var songId = await db.Songs.Where(s => s.SongUlid == songUlid).Select(s => (int?)s.SongId).FirstOrDefaultAsync();
        if (songId is null) return NotFound();

        var rows = await db.Database.SqlQuery<AnnualRankRow>($"""
            WITH yearly AS (
                SELECT SongId, YEAR(PlayedAt) AS Year, COUNT(*) AS Plays
                FROM Plays
                GROUP BY SongId, YEAR(PlayedAt)
            ),
            ranked AS (
                SELECT SongId, Year, Plays,
                       CAST(RANK() OVER (PARTITION BY Year ORDER BY Plays DESC) AS SIGNED) AS Rank
                FROM yearly
            )
            SELECT Year, Plays, Rank
            FROM ranked
            WHERE SongId = {songId}
            ORDER BY Year
            """).ToListAsync();

        cache.Set(key, rows, TimeSpan.FromHours(1));
        return Ok(rows);
    }

    [HttpGet("{songUlid}/play-frequency")]
    public async Task<IActionResult> GetPlayFrequency(string songUlid)
    {
        var songId = await db.Songs.Where(s => s.SongUlid == songUlid).Select(s => (int?)s.SongId).FirstOrDefaultAsync();
        if (songId is null) return NotFound();

        var byHour = await db.Plays
            .Where(p => p.SongId == songId)
            .GroupBy(p => p.PlayedAt.Hour)
            .Select(g => new { Hour = g.Key, Count = g.Count() })
            .OrderBy(g => g.Hour)
            .ToListAsync();

        var byDayOfWeek = await db.Plays
            .Where(p => p.SongId == songId)
            .GroupBy(p => p.PlayedAt.DayOfWeek)
            .Select(g => new { Day = g.Key, Count = g.Count() })
            .OrderBy(g => g.Day)
            .ToListAsync();

        var byMonth = await db.Plays
            .Where(p => p.SongId == songId)
            .GroupBy(p => new { p.PlayedAt.Year, p.PlayedAt.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Count = g.Count() })
            .OrderBy(g => g.Year).ThenBy(g => g.Month)
            .ToListAsync();

        return Ok(new { byHour, byDayOfWeek, byMonth });
    }
}

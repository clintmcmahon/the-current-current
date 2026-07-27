using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ArtistsController(AppDbContext db, IMemoryCache cache) : ControllerBase
{
    private static string SanitizeTerm(string term) =>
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

    private async Task<string?> ResolveSlugToArtistId(string slug)
    {
        var cacheKey = $"artist-slug:{slug}";
        if (cache.TryGetValue(cacheKey, out string? cached)) return cached;

        var artists = await db.Songs
            .Where(s => s.ArtistId != null)
            .Select(s => new { s.Artist, s.ArtistId })
            .Distinct()
            .ToListAsync();

        var match = artists.FirstOrDefault(a => Slugify(a.Artist!) == slug);
        if (match == null) return null;

        cache.Set(cacheKey, match.ArtistId, TimeSpan.FromHours(1));
        return match.ArtistId;
    }

    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        if (string.IsNullOrWhiteSpace(q)) return BadRequest("Query required");

        var term = q.Trim();

        var matchingArtistIds = await db.Songs
            .Where(s => EF.Functions.Like(s.Artist, $"%{SanitizeTerm(term)}%") && s.ArtistId != null)
            .Select(s => s.ArtistId!)
            .Distinct()
            .ToListAsync();

        var total = matchingArtistIds.Count;

        var results = await db.Plays
            .Where(p => matchingArtistIds.Contains(p.Song.ArtistId!))
            .GroupBy(p => new { p.Song.Artist, p.Song.ArtistId })
            .Select(g => new
            {
                g.Key.Artist,
                g.Key.ArtistId,
                PlayCount = g.Count(),
                SongCount = g.Select(p => p.SongId).Distinct().Count()
            })
            .OrderByDescending(a => a.PlayCount)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return Ok(new { total, page, pageSize, results });
    }

    [HttpGet("{artistId}")]
    public async Task<IActionResult> GetArtist(string artistId)
    {
        if (!Guid.TryParse(artistId, out _))
        {
            var resolved = await ResolveSlugToArtistId(artistId);
            if (resolved == null) return NotFound();
            artistId = resolved;
        }

        var songs = await db.Songs
            .Where(s => s.ArtistId == artistId)
            .Select(s => new
            {
                s.SongUlid,
                s.Title,
                s.Album,
                s.ArtUrl,
                s.SpotifyId,
                s.Duration,
                PlayCount = s.Plays.Count,
                LastPlayed = s.Plays.Max(p => (DateTimeOffset?)p.PlayedAt)
            })
            .OrderByDescending(s => s.PlayCount)
            .ToListAsync();

        if (songs.Count == 0) return NotFound();

        var firstSong = await db.Songs.Where(s => s.ArtistId == artistId).FirstOrDefaultAsync();
        var totalPlays = songs.Sum(s => s.PlayCount);

        var playsPerYear = await db.Plays
            .Where(p => p.Song.ArtistId == artistId)
            .GroupBy(p => p.PlayedAt.Year)
            .Select(g => new { Year = g.Key, Count = g.Count() })
            .OrderBy(g => g.Year)
            .ToListAsync();

        return Ok(new
        {
            Artist = firstSong!.Artist,
            ArtistId = artistId,
            TotalPlays = totalPlays,
            SongCount = songs.Count,
            Songs = songs,
            PlaysPerYear = playsPerYear
        });
    }

    [HttpGet("{artistId}/annual-rank")]
    public async Task<IActionResult> GetAnnualRank(string artistId)
    {
        if (!Guid.TryParse(artistId, out _))
        {
            var resolved = await ResolveSlugToArtistId(artistId);
            if (resolved == null) return NotFound();
            artistId = resolved;
        }

        var key = $"artist-annual-rank:{artistId}";
        if (cache.TryGetValue(key, out var cached)) return Ok(cached);

        var exists = await db.Songs.AnyAsync(s => s.ArtistId == artistId);
        if (!exists) return NotFound();

        var rows = await db.Database.SqlQuery<AnnualRankRow>($"""
            WITH yearly AS (
                SELECT s.ArtistId, YEAR(p.PlayedAt) AS Year, COUNT(*) AS Plays
                FROM Plays p
                INNER JOIN Songs s ON p.SongId = s.SongId
                WHERE s.ArtistId IS NOT NULL
                GROUP BY s.ArtistId, YEAR(p.PlayedAt)
            ),
            ranked AS (
                SELECT ArtistId, Year, Plays,
                       CAST(RANK() OVER (PARTITION BY Year ORDER BY Plays DESC) AS SIGNED) AS Rank
                FROM yearly
            )
            SELECT Year, Plays, Rank
            FROM ranked
            WHERE ArtistId = {artistId}
            ORDER BY Year
            """).ToListAsync();

        cache.Set(key, rows, TimeSpan.FromHours(1));
        return Ok(rows);
    }
}

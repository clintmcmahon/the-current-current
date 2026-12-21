using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Data;
using TheCurrentCurrent.Api.Services;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SongsController(AppDbContext db, SlugIndex slugs, AnnualRankIndex ranks) : ControllerBase
{
    private static string ToFullTextTerm(string term) =>
        new string(term.Where(c => !"+-><()~*\"@".Contains(c)).ToArray()).Trim();

    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        if (string.IsNullOrWhiteSpace(q)) return BadRequest("Query required");
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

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
        var songUlid = await slugs.FindSongUlidAsync(artistSlug, titleSlug);
        if (songUlid == null) return NotFound();

        return await GetSong(songUlid);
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
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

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
        var rows = await ranks.ForSongAsync(songUlid);
        if (rows.Count == 0) return NotFound();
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

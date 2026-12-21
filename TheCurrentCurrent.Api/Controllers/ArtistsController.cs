using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Data;
using TheCurrentCurrent.Api.Services;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ArtistsController(AppDbContext db, SlugIndex slugs, AnnualRankIndex ranks) : ControllerBase
{
    private static string SanitizeTerm(string term) =>
        new string(term.Where(c => !"+-><()~*\"@".Contains(c)).ToArray()).Trim();

    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        if (string.IsNullOrWhiteSpace(q)) return BadRequest("Query required");
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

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
            var resolved = await slugs.FindArtistIdAsync(artistId);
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
            var resolved = await slugs.FindArtistIdAsync(artistId);
            if (resolved == null) return NotFound();
            artistId = resolved;
        }

        var rows = await ranks.ForArtistAsync(artistId);
        if (rows.Count == 0) return NotFound();
        return Ok(rows);
    }
}

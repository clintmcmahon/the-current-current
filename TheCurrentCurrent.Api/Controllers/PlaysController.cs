using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class PlaysController(AppDbContext db) : ControllerBase
{
    private static readonly TimeZoneInfo CentralTime =
        TimeZoneInfo.FindSystemTimeZoneById(
            OperatingSystem.IsWindows() ? "Central Standard Time" : "America/Chicago");

    [HttpGet]
    public async Task<IActionResult> GetByDate([FromQuery] DateOnly? date)
    {
        var targetDate = date ?? DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, CentralTime));

        // Convert the requested calendar date to a UTC window using Central Time
        var startUtc = TimeZoneInfo.ConvertTimeToUtc(targetDate.ToDateTime(TimeOnly.MinValue), CentralTime);
        var endUtc = TimeZoneInfo.ConvertTimeToUtc(targetDate.ToDateTime(TimeOnly.MaxValue), CentralTime);

        var plays = await db.Plays
            .Where(p => p.PlayedAt >= startUtc && p.PlayedAt <= endUtc)
            .OrderByDescending(p => p.PlayedAt)
            .Select(p => new
            {
                p.PlayId,
                p.PlayedAt,
                p.AdditionalText,
                Song = new
                {
                    p.Song.SongUlid,
                    p.Song.Title,
                    p.Song.Artist,
                    p.Song.ArtistId,
                    p.Song.Album,
                    p.Song.ArtUrl,
                    p.Song.SpotifyId,
                    p.Song.Duration
                }
            })
            .ToListAsync();

        return Ok(new { date = targetDate, plays });
    }

    [HttpGet("recent")]
    public async Task<IActionResult> GetRecent([FromQuery] int count = 10)
    {
        count = Math.Clamp(count, 1, 50);

        var plays = await db.Plays
            .OrderByDescending(p => p.PlayedAt)
            .Take(count)
            .Select(p => new
            {
                p.PlayId,
                p.PlayedAt,
                Song = new
                {
                    p.Song.SongUlid,
                    p.Song.Title,
                    p.Song.Artist,
                    p.Song.ArtistId,
                    p.Song.Album,
                    p.Song.ArtUrl,
                    p.Song.Duration
                }
            })
            .ToListAsync();

        return Ok(plays);
    }
}

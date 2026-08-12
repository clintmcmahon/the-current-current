using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Controllers;
using TheCurrentCurrent.Api.Data;
using TheCurrentCurrent.Api.Data.Models;

namespace TheCurrentCurrent.Api.Services;

public record RecapSong(
    string? SongUlid, string Title, string Artist, string? ArtistId,
    string? Album, string? ArtUrl, int PlayCount);

public record RecapArtist(string Artist, string? ArtistId, int PlayCount, int UniqueSongs);

public record RecapDay(int Year, int Month, int Day, int Count);

public record MonthlyRecapDto(
    int Year,
    int Month,
    string MonthName,
    int TotalPlays,
    int PriorMonthPlays,
    int UniqueSongs,
    int UniqueArtists,
    int NewSongCount,
    IReadOnlyList<RecapSong> TopSongs,
    IReadOnlyList<RecapArtist> TopArtists,
    IReadOnlyList<RecapDay> PlaysPerDay,
    IReadOnlyList<RecapSong> NewToRotation);

/// <summary>
/// Builds and stores monthly recaps. The heavy aggregation runs in the background
/// (see <see cref="RecapBackgroundService"/>); requests read the stored payload.
/// </summary>
public class RecapService(AppDbContext db, ILogger<RecapService> logger)
{
    public static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <summary>Data starts at The Current's first broadcast.</summary>
    public static readonly DateOnly FirstMonth = new(2005, 12, 1);

    /// <summary>Stored payload for a month, generating it on the spot if it isn't there yet.</summary>
    public async Task<string?> GetPayloadAsync(int year, int month, CancellationToken ct = default)
    {
        var stored = await db.MonthlyRecaps
            .AsNoTracking()
            .Where(r => r.Year == year && r.Month == month)
            .Select(r => r.PayloadJson)
            .FirstOrDefaultAsync(ct);

        if (stored != null) return stored;

        logger.LogInformation("No stored recap for {Year}-{Month}, generating on demand", year, month);
        var recap = await GenerateAsync(year, month, ct);
        return JsonSerializer.Serialize(recap, JsonOptions);
    }

    /// <summary>Builds the recap for a month and stores it. Months with no plays are not stored.</summary>
    public async Task<MonthlyRecapDto> GenerateAsync(int year, int month, CancellationToken ct = default)
    {
        var recap = await BuildAsync(year, month, ct);
        if (recap.TotalPlays == 0) return recap;

        var snapshot = await db.MonthlyRecaps.FirstOrDefaultAsync(r => r.Year == year && r.Month == month, ct);
        if (snapshot == null)
        {
            snapshot = new MonthlyRecapSnapshot { Year = year, Month = month };
            db.MonthlyRecaps.Add(snapshot);
        }

        snapshot.PayloadJson = JsonSerializer.Serialize(recap, JsonOptions);
        snapshot.TotalPlays = recap.TotalPlays;
        snapshot.UniqueSongs = recap.UniqueSongs;
        snapshot.NewSongCount = recap.NewSongCount;
        snapshot.IsFinal = await IsMonthSettledAsync(year, month, ct);
        snapshot.GeneratedAt = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);
        return recap;
    }

    /// <summary>
    /// Generates every fully-ingested month that has no final snapshot yet — the historical
    /// backfill on first run, and the just-finished month on the first of each month.
    /// </summary>
    public async Task<int> GenerateMissingAsync(CancellationToken ct = default)
    {
        var ingestedThrough = await IngestedThroughAsync(ct);
        if (ingestedThrough == null) return 0;

        var done = (await db.MonthlyRecaps
                .AsNoTracking()
                .Where(r => r.IsFinal)
                .Select(r => new { r.Year, r.Month })
                .ToListAsync(ct))
            .Select(r => (r.Year, r.Month))
            .ToHashSet();

        var generated = 0;

        for (var m = FirstMonth; ; m = m.AddMonths(1))
        {
            ct.ThrowIfCancellationRequested();

            // Only months that are over *and* fully ingested can be finalized
            var monthEnd = new DateTimeOffset(m.Year, m.Month, 1, 0, 0, 0, TimeSpan.Zero).AddMonths(1);
            if (monthEnd > ingestedThrough) break;
            if (done.Contains((m.Year, m.Month))) continue;

            var recap = await GenerateAsync(m.Year, m.Month, ct);
            if (recap.TotalPlays == 0) continue;

            generated++;
            logger.LogInformation("Generated recap for {Year}-{Month:00} ({Plays} plays)",
                m.Year, m.Month, recap.TotalPlays);
        }

        return generated;
    }

    /// <summary>Refreshes the in-progress month so the current recap page stays close to live.</summary>
    public async Task RefreshCurrentMonthAsync(CancellationToken ct = default)
    {
        var now = DateTime.Now;
        await GenerateAsync(now.Year, now.Month, ct);
    }

    /// <summary>
    /// A month is settled once it is over and ingestion has moved past it. Ingestion backfills
    /// chronologically, so the newest play tells us how far the archive actually reaches — without
    /// this, a first run would freeze half-ingested months as final.
    /// </summary>
    private async Task<bool> IsMonthSettledAsync(int year, int month, CancellationToken ct)
    {
        var now = DateTime.Now;
        var monthIsOver = year < now.Year || (year == now.Year && month < now.Month);
        if (!monthIsOver) return false;

        var ingestedThrough = await IngestedThroughAsync(ct);
        var monthEnd = new DateTimeOffset(year, month, 1, 0, 0, 0, TimeSpan.Zero).AddMonths(1);
        return ingestedThrough != null && monthEnd <= ingestedThrough;
    }

    private async Task<DateTimeOffset?> IngestedThroughAsync(CancellationToken ct) =>
        await db.Plays.MaxAsync(p => (DateTimeOffset?)p.PlayedAt, ct);

    private async Task<MonthlyRecapDto> BuildAsync(int year, int month, CancellationToken ct)
    {
        var monthStart = new DateTimeOffset(year, month, 1, 0, 0, 0, TimeSpan.Zero);
        var monthEnd = monthStart.AddMonths(1);
        var priorStart = monthStart.AddMonths(-1);

        var inMonth = db.Plays.Where(p => p.PlayedAt >= monthStart && p.PlayedAt < monthEnd);

        var totalPlays = await inMonth.CountAsync(ct);

        var priorMonthPlays = await db.Plays
            .Where(p => p.PlayedAt >= priorStart && p.PlayedAt < monthStart)
            .CountAsync(ct);

        var uniqueSongs = await inMonth.Select(p => p.SongId).Distinct().CountAsync(ct);

        var uniqueArtists = await inMonth
            .Select(p => p.Song.ArtistId)
            .Where(id => id != null)
            .Distinct()
            .CountAsync(ct);

        // Debuts: played this month, never played before it. The NOT EXISTS seeks the
        // (SongId, PlayedAt) index per candidate rather than grouping the whole Plays table.
        var newSongCount = await db.Database.SqlQuery<int>($"""
            SELECT COUNT(DISTINCT p.SongId) AS Value
            FROM Plays p
            WHERE p.PlayedAt >= {monthStart} AND p.PlayedAt < {monthEnd}
              AND NOT EXISTS (
                SELECT 1 FROM Plays p2
                WHERE p2.SongId = p.SongId AND p2.PlayedAt < {monthStart})
            """).SingleAsync(ct);

        // These project into anonymous types and map after materializing — EF can't
        // translate a record constructor inside a grouped projection.
        var topSongRows = await inMonth
            .GroupBy(p => p.SongId)
            .Select(g => new { SongId = g.Key, PlayCount = g.Count() })
            .OrderByDescending(g => g.PlayCount)
            .Take(10)
            .Join(db.Songs, g => g.SongId, s => s.SongId, (g, s) => new {
                s.SongUlid, s.Title, s.Artist, s.ArtistId, s.Album, s.ArtUrl, g.PlayCount
            })
            .ToListAsync(ct);

        var topSongs = topSongRows
            .Select(s => new RecapSong(s.SongUlid, s.Title, s.Artist, s.ArtistId, s.Album, s.ArtUrl, s.PlayCount))
            .ToList();

        var topArtistRows = await inMonth
            .GroupBy(p => new { p.Song.Artist, p.Song.ArtistId })
            .Select(g => new {
                g.Key.Artist,
                g.Key.ArtistId,
                PlayCount = g.Count(),
                UniqueSongs = g.Select(p => p.SongId).Distinct().Count()
            })
            .OrderByDescending(g => g.PlayCount)
            .Take(10)
            .ToListAsync(ct);

        var topArtists = topArtistRows
            .Select(a => new RecapArtist(a.Artist, a.ArtistId, a.PlayCount, a.UniqueSongs))
            .ToList();

        var playsPerDayRows = await inMonth
            .GroupBy(p => new { p.PlayedAt.Year, p.PlayedAt.Month, p.PlayedAt.Day })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Day, Count = g.Count() })
            .OrderBy(g => g.Year).ThenBy(g => g.Month).ThenBy(g => g.Day)
            .ToListAsync(ct);

        var playsPerDay = playsPerDayRows
            .Select(d => new RecapDay(d.Year, d.Month, d.Day, d.Count))
            .ToList();

        var newRotData = await db.Database.SqlQuery<SongPlayCountRow>($"""
            SELECT p.SongId, COUNT(*) AS PlayCount
            FROM Plays p
            WHERE p.PlayedAt >= {monthStart} AND p.PlayedAt < {monthEnd}
              AND NOT EXISTS (
                SELECT 1 FROM Plays p2
                WHERE p2.SongId = p.SongId AND p2.PlayedAt < {monthStart})
            GROUP BY p.SongId
            ORDER BY PlayCount DESC
            LIMIT 5
            """).ToListAsync(ct);

        var newRotIds = newRotData.Select(g => g.SongId).ToList();
        var newRotSongs = await db.Songs
            .Where(s => newRotIds.Contains(s.SongId))
            .ToDictionaryAsync(s => s.SongId, ct);

        var newToRotation = newRotData
            .Where(g => newRotSongs.ContainsKey(g.SongId))
            .Select(g =>
            {
                var s = newRotSongs[g.SongId];
                return new RecapSong(s.SongUlid, s.Title, s.Artist, s.ArtistId, s.Album, s.ArtUrl, g.PlayCount);
            })
            .ToList();

        return new MonthlyRecapDto(
            year,
            month,
            new DateTime(year, month, 1).ToString("MMMM"),
            totalPlays,
            priorMonthPlays,
            uniqueSongs,
            uniqueArtists,
            newSongCount,
            topSongs,
            topArtists,
            playsPerDay,
            newToRotation);
    }
}

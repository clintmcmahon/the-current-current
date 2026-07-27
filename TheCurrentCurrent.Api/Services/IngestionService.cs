using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Data;
using TheCurrentCurrent.Api.Data.Models;

namespace TheCurrentCurrent.Api.Services;

public class IngestionService(
    TheCurrentApiClient apiClient,
    AppDbContext db,
    ILogger<IngestionService> logger)
{
    private static readonly DateOnly LaunchDate = new(2005, 12, 22);

    private static readonly TimeZoneInfo CentralTime =
        TimeZoneInfo.FindSystemTimeZoneById(
            OperatingSystem.IsWindows() ? "Central Standard Time" : "America/Chicago");

    public IngestionStatus Status { get; private set; } = new();

    public async Task RunBackfillAsync(CancellationToken ct)
    {
        var earliestInDb = await db.Plays
            .OrderBy(p => p.PlayedAt)
            .Select(p => (DateOnly?)DateOnly.FromDateTime(p.PlayedAt.DateTime))
            .FirstOrDefaultAsync(ct);

        var startDate = earliestInDb.HasValue && earliestInDb.Value <= LaunchDate
            ? LaunchDate
            : LaunchDate;

        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, CentralTime));
        var latestInDb = await db.Plays
            .OrderByDescending(p => p.PlayedAt)
            .Select(p => (DateOnly?)DateOnly.FromDateTime(p.PlayedAt.DateTime))
            .FirstOrDefaultAsync(ct);

        // Re-process the last ingested date in case the app stopped mid-day
        var backfillFrom = latestInDb.HasValue ? latestInDb.Value : LaunchDate;

        if (backfillFrom > today)
        {
            logger.LogInformation("Database is up to date through {Date}", latestInDb);
            Status = Status with { IsComplete = true };
            return;
        }

        var totalDays = (today.DayNumber - backfillFrom.DayNumber) + 1;
        Status = Status with { TotalDays = totalDays, ProcessedDays = 0, IsRunning = true };

        logger.LogInformation("Starting backfill from {Start} to {End} ({Days} days)", backfillFrom, today, totalDays);

        var current = backfillFrom;
        while (current <= today && !ct.IsCancellationRequested)
        {
            await IngestDateAsync(current, ct);
            Status = Status with { ProcessedDays = Status.ProcessedDays + 1, CurrentDate = current };
            current = current.AddDays(1);
            await Task.Delay(500, ct);
        }

        Status = Status with { IsRunning = false, IsComplete = true };
        logger.LogInformation("Backfill complete");
    }

    public async Task IngestTodayAsync(CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, CentralTime));
        await IngestDateAsync(today, ct);
    }

    public async Task RehydrateDateRangeAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        logger.LogInformation("Starting rehydration from {From} to {To}", from, to);
        var current = from;
        while (current <= to && !ct.IsCancellationRequested)
        {
            await IngestDateAsync(current, ct);
            current = current.AddDays(1);
            await Task.Delay(500, ct);
        }
        logger.LogInformation("Rehydration complete through {To}", to);
    }

    private async Task IngestDateAsync(DateOnly date, CancellationToken ct)
    {
        var playlist = await apiClient.GetPlaylistAsync(date, ct);
        if (playlist is null || playlist.Plays.Count == 0)
        {
            logger.LogDebug("No plays returned for {Date}", date);
            return;
        }

        var startUtc = TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(TimeOnly.MinValue), CentralTime);
        var endUtc = TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(TimeOnly.MaxValue), CentralTime);

        var existingPlayIds = await db.Plays
            .Where(p => p.PlayedAt >= startUtc && p.PlayedAt <= endUtc)
            .Select(p => p.PlayId)
            .ToHashSetAsync(ct);

        var newPlays = playlist.Plays.Where(p => !existingPlayIds.Contains(p.PlayId)).ToList();
        if (newPlays.Count == 0) return;

        foreach (var play in newPlays)
        {
            // Find or create our own Artist record keyed by The Current's artist_ulid (falls back to name)
            var artist = play.Song.ArtistUlid != null
                ? await db.Artists.FirstOrDefaultAsync(a => a.Songs.Any(s => s.ArtistUlid == play.Song.ArtistUlid), ct)
                : await db.Artists.FirstOrDefaultAsync(a => a.Name == play.Song.Artist, ct);

            if (artist is null)
            {
                artist = new Artist
                {
                    ArtistId = Guid.NewGuid().ToString(),
                    Name = play.Song.Artist ?? string.Empty
                };
                db.Artists.Add(artist);
                await db.SaveChangesAsync(ct);
            }

            var song = await db.Songs.FindAsync([play.Song.SongId], ct);
            if (song is null)
            {
                song = new Song
                {
                    SongId = play.Song.SongId,
                    SongUlid = Guid.NewGuid().ToString(),
                    ArtistId = artist.ArtistId,
                    Title = play.Song.Title ?? string.Empty,
                    Artist = play.Song.Artist ?? string.Empty,
                    ArtistUlid = play.Song.ArtistUlid,
                    Album = play.Song.Album,
                    AlbumMbid = play.Song.AlbumMbid,
                    ArtUrl = play.Song.ArtUrl,
                    SpotifyId = play.Song.SpotifyId,
                    Duration = play.Song.Duration,
                    SongType = play.Song.SongType
                };
                db.Songs.Add(song);
            }
            else
            {
                // Update mutable fields that may change
                song.ArtUrl = play.Song.ArtUrl;
                song.SpotifyId ??= play.Song.SpotifyId;
                song.ArtistId ??= artist.ArtistId;
            }

            db.Plays.Add(new Play
            {
                PlayId = play.PlayId,
                SongId = play.Song.SongId,
                PlayedAt = play.PlayedAt,
                AdditionalText = play.AdditionalText
            });
        }

        await db.SaveChangesAsync(ct);
        logger.LogDebug("Ingested {Count} plays for {Date}", newPlays.Count, date);
    }
}

public record IngestionStatus
{
    public bool IsRunning { get; init; }
    public bool IsComplete { get; init; }
    public int TotalDays { get; init; }
    public int ProcessedDays { get; init; }
    public DateOnly? CurrentDate { get; init; }
    public double ProgressPercent => TotalDays == 0 ? 0 : Math.Round((double)ProcessedDays / TotalDays * 100, 1);
}

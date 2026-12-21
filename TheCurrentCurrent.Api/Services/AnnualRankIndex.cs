using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Controllers;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Services;

/// <summary>
/// Yearly play-count ranks for every song and artist. Ranking one means ranking them all, so the
/// result is computed once an hour and shared rather than aggregating the Plays table per request.
/// </summary>
public class AnnualRankIndex(IServiceScopeFactory scopeFactory)
{
    private readonly CachedRanks _songs = new(scopeFactory, $"""
        SELECT s.SongUlid AS Id, r.Year, r.Plays, r.`Rank`
        FROM (
            SELECT SongId, YEAR(PlayedAt) AS Year, COUNT(*) AS Plays,
                   CAST(RANK() OVER (PARTITION BY YEAR(PlayedAt) ORDER BY COUNT(*) DESC) AS SIGNED) AS `Rank`
            FROM Plays
            GROUP BY SongId, YEAR(PlayedAt)
        ) AS r
        INNER JOIN Songs s ON s.SongId = r.SongId
        WHERE s.SongUlid IS NOT NULL
        """);

    // Counting per song before joining keeps the join to a fraction of the Plays table
    private readonly CachedRanks _artists = new(scopeFactory, $"""
        SELECT s.ArtistId AS Id, c.Year, CAST(SUM(c.Plays) AS SIGNED) AS Plays,
               CAST(RANK() OVER (PARTITION BY c.Year ORDER BY SUM(c.Plays) DESC) AS SIGNED) AS `Rank`
        FROM (
            SELECT SongId, YEAR(PlayedAt) AS Year, COUNT(*) AS Plays
            FROM Plays
            GROUP BY SongId, YEAR(PlayedAt)
        ) AS c
        INNER JOIN Songs s ON s.SongId = c.SongId
        WHERE s.ArtistId IS NOT NULL
        GROUP BY s.ArtistId, c.Year
        """);

    /// <summary>Ranks in year order, or empty if the song is unknown or hasn't been ranked yet.</summary>
    public Task<IReadOnlyList<AnnualRankRow>> ForSongAsync(string songUlid) => _songs.GetAsync(songUlid);

    /// <inheritdoc cref="ForSongAsync"/>
    public Task<IReadOnlyList<AnnualRankRow>> ForArtistAsync(string artistId) => _artists.GetAsync(artistId);

    private sealed record Row(string Id, int Year, int Plays, int Rank);

    private sealed class CachedRanks(IServiceScopeFactory scopeFactory, FormattableString sql)
    {
        private static readonly TimeSpan MaxAge = TimeSpan.FromHours(1);

        private sealed record Snapshot(Dictionary<string, AnnualRankRow[]> Ranks, DateTime BuiltAt)
        {
            public bool IsFresh => DateTime.UtcNow - BuiltAt < MaxAge;
        }

        private readonly SemaphoreSlim _buildLock = new(1, 1);
        private volatile Snapshot? _snapshot;

        public async Task<IReadOnlyList<AnnualRankRow>> GetAsync(string id) =>
            (await GetSnapshotAsync()).Ranks.GetValueOrDefault(id) ?? [];

        private async Task<Snapshot> GetSnapshotAsync()
        {
            if (_snapshot is { IsFresh: true } current) return current;

            await _buildLock.WaitAsync();
            try
            {
                // Another request may have rebuilt it while this one waited
                if (_snapshot is { IsFresh: true } rebuilt) return rebuilt;
                return _snapshot = await BuildAsync();
            }
            finally
            {
                _buildLock.Release();
            }
        }

        private async Task<Snapshot> BuildAsync()
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var rows = await db.Database.SqlQuery<Row>(sql).ToListAsync();

            // MySQL compared these ids case-insensitively, so keep doing that
            var ranks = rows
                .GroupBy(r => r.Id, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(
                    g => g.Key,
                    g => g.OrderBy(r => r.Year).Select(r => new AnnualRankRow(r.Year, r.Plays, r.Rank)).ToArray(),
                    StringComparer.OrdinalIgnoreCase);
            return new Snapshot(ranks, DateTime.UtcNow);
        }
    }
}

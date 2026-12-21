using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Services;

/// <summary>
/// Resolves URL slugs to ids from memory. Slugs aren't stored, so matching one means reading every
/// song. Doing that per request let a crawler walking the sitemap trigger a full table load per page.
/// </summary>
public class SlugIndex(IServiceScopeFactory scopeFactory)
{
    private static readonly TimeSpan MaxAge = TimeSpan.FromHours(1);

    // A miss may be a song that was just ingested, so it can force a rebuild, but only this often
    private static readonly TimeSpan MissRebuildInterval = TimeSpan.FromMinutes(1);

    private sealed record Snapshot(
        Dictionary<(string Artist, string Title), string> Songs,
        Dictionary<string, string> Artists,
        DateTime BuiltAt);

    private readonly SemaphoreSlim _buildLock = new(1, 1);
    private volatile Snapshot? _snapshot;

    public Task<string?> FindSongUlidAsync(string artistSlug, string titleSlug) =>
        FindAsync(s => s.Songs.GetValueOrDefault((artistSlug, titleSlug)));

    public Task<string?> FindArtistIdAsync(string slug) =>
        FindAsync(s => s.Artists.GetValueOrDefault(slug));

    private async Task<string?> FindAsync(Func<Snapshot, string?> find)
    {
        var snapshot = await GetSnapshotAsync(MaxAge);
        return find(snapshot) ?? find(await GetSnapshotAsync(MissRebuildInterval));
    }

    private async Task<Snapshot> GetSnapshotAsync(TimeSpan maxAge)
    {
        if (_snapshot is { } current && DateTime.UtcNow - current.BuiltAt < maxAge) return current;

        await _buildLock.WaitAsync();
        try
        {
            // Another request may have rebuilt it while this one waited
            if (_snapshot is { } rebuilt && DateTime.UtcNow - rebuilt.BuiltAt < maxAge) return rebuilt;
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

        var rows = await db.Songs
            .OrderBy(s => s.SongId)
            .Select(s => new { s.SongUlid, s.Title, s.Artist, s.ArtistId })
            .ToListAsync();

        var songs = new Dictionary<(string, string), string>(rows.Count);
        var artists = new Dictionary<string, string>();
        foreach (var row in rows)
        {
            var artistSlug = Slugify(row.Artist);
            if (row.SongUlid != null) songs.TryAdd((artistSlug, Slugify(row.Title)), row.SongUlid);
            if (row.ArtistId != null) artists.TryAdd(artistSlug, row.ArtistId);
        }

        return new Snapshot(songs, artists, DateTime.UtcNow);
    }

    private static string Slugify(string s)
    {
        var sb = new StringBuilder();
        foreach (var c in s.Normalize(NormalizationForm.FormD))
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(c);
        return Regex.Replace(sb.ToString().ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
    }
}

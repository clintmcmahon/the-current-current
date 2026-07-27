using System.Text.Json;
using System.Text.Json.Serialization;

namespace TheCurrentCurrent.Api.Services;

public class TheCurrentApiClient(HttpClient httpClient, ILogger<TheCurrentApiClient> logger)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public async Task<PlaylistResponse?> GetPlaylistAsync(DateOnly date, CancellationToken ct = default)
    {
        var url = $"https://www.thecurrent.org/api/playlist/the-current/{date:yyyy-MM-dd}";
        try
        {
            var response = await httpClient.GetAsync(url, ct);
            response.EnsureSuccessStatusCode();
            var stream = await response.Content.ReadAsStreamAsync(ct);
            return await JsonSerializer.DeserializeAsync<PlaylistResponse>(stream, JsonOptions, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to fetch playlist for {Date}", date);
            return null;
        }
    }
}

public class PlaylistResponse
{
    public List<PlayDto> Plays { get; set; } = [];
}

public class PlayDto
{
    [JsonPropertyName("play_id")]
    public int PlayId { get; set; }

    [JsonPropertyName("service_id")]
    public int ServiceId { get; set; }

    [JsonPropertyName("played_at")]
    public DateTimeOffset PlayedAt { get; set; }

    [JsonPropertyName("additional_text")]
    public string? AdditionalText { get; set; }

    public SongDto Song { get; set; } = null!;
}

public class SongDto
{
    [JsonPropertyName("song_id")]
    public int SongId { get; set; }

    public string? Title { get; set; }

    public string? Artist { get; set; }

    [JsonPropertyName("artist_ulid")]
    public string? ArtistUlid { get; set; }

    public string? Album { get; set; }

    [JsonPropertyName("album_mbid")]
    public string? AlbumMbid { get; set; }

    [JsonPropertyName("art_url")]
    public string? ArtUrl { get; set; }

    [JsonPropertyName("spotify_id")]
    public string? SpotifyId { get; set; }

    public string? Duration { get; set; }

    [JsonPropertyName("song_type")]
    public string? SongType { get; set; }
}

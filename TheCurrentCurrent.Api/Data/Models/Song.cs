using System.ComponentModel.DataAnnotations;

namespace TheCurrentCurrent.Api.Data.Models;

public class Song
{
    [Key]
    public int SongId { get; set; }

    [Required, MaxLength(500)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(500)]
    public string Artist { get; set; } = string.Empty;

    [MaxLength(36)]
    public string? SongUlid { get; set; }

    [MaxLength(36)]
    public string? ArtistId { get; set; }

    public Artist? ArtistRecord { get; set; }

    // Source data from The Current — kept for ingestion deduplication, not exposed in URLs
    [MaxLength(26)]
    public string? ArtistUlid { get; set; }

    [MaxLength(500)]
    public string? Album { get; set; }

    [MaxLength(36)]
    public string? AlbumMbid { get; set; }

    [MaxLength(1000)]
    public string? ArtUrl { get; set; }

    [MaxLength(100)]
    public string? SpotifyId { get; set; }

    [MaxLength(20)]
    public string? Duration { get; set; }

    [MaxLength(100)]
    public string? SongType { get; set; }

    public ICollection<Play> Plays { get; set; } = [];
}

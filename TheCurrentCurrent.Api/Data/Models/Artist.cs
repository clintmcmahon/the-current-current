using System.ComponentModel.DataAnnotations;

namespace TheCurrentCurrent.Api.Data.Models;

public class Artist
{
    [Key, MaxLength(36)]
    public string ArtistId { get; set; } = string.Empty;

    [Required, MaxLength(500)]
    public string Name { get; set; } = string.Empty;

    public ICollection<Song> Songs { get; set; } = [];
}

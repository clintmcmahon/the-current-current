using System.ComponentModel.DataAnnotations;

namespace TheCurrentCurrent.Api.Data.Models;

public class Play
{
    [Key]
    public int PlayId { get; set; }

    public int SongId { get; set; }
    public Song Song { get; set; } = null!;

    public DateTimeOffset PlayedAt { get; set; }

    [MaxLength(500)]
    public string? AdditionalText { get; set; }
}

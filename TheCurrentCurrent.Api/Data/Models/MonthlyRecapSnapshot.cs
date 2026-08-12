using System.ComponentModel.DataAnnotations;

namespace TheCurrentCurrent.Api.Data.Models;

/// <summary>
/// A pre-rendered monthly recap. Generated in the background so the recap pages
/// serve a stored blob instead of aggregating millions of plays per request.
/// </summary>
public class MonthlyRecapSnapshot
{
    [Key]
    public int MonthlyRecapSnapshotId { get; set; }

    public int Year { get; set; }
    public int Month { get; set; }

    /// <summary>The recap response body, already serialized in the shape the client expects.</summary>
    [Required]
    public string PayloadJson { get; set; } = string.Empty;

    // Denormalized so the recap index can be served without deserializing every payload
    public int TotalPlays { get; set; }
    public int UniqueSongs { get; set; }
    public int NewSongCount { get; set; }

    /// <summary>True once the month is over — a final snapshot is never regenerated.</summary>
    public bool IsFinal { get; set; }

    public DateTimeOffset GeneratedAt { get; set; }
}

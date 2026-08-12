using Microsoft.EntityFrameworkCore;
using TheCurrentCurrent.Api.Data.Models;

namespace TheCurrentCurrent.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Song> Songs => Set<Song>();
    public DbSet<Play> Plays => Set<Play>();
    public DbSet<Artist> Artists => Set<Artist>();
    public DbSet<MonthlyRecapSnapshot> MonthlyRecaps => Set<MonthlyRecapSnapshot>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Play>(e =>
        {
            e.HasIndex(p => p.PlayedAt);
            e.HasIndex(p => p.SongId);
            // Per-song queries sorted by date (plays list, frequency, annual rank)
            e.HasIndex(p => new { p.SongId, p.PlayedAt });
            // Date-range-first aggregations (TopSongs/TopArtists rolling, Trending) —
            // covering index so MySQL never reads the table row, only the index
            e.HasIndex(p => new { p.PlayedAt, p.SongId });
        });

        modelBuilder.Entity<Song>(e =>
        {
            e.HasIndex(s => s.Artist);
            e.HasIndex(s => s.ArtistUlid);
            e.HasIndex(s => s.SongUlid).IsUnique();
            e.HasIndex(s => s.ArtistId);
            e.HasOne(s => s.ArtistRecord).WithMany(a => a.Songs).HasForeignKey(s => s.ArtistId).IsRequired(false);
            // Full-text search on title + artist — replaces leading-wildcard LIKE scans
            e.HasIndex(s => new { s.Title, s.Artist }).IsFullText();
        });

        modelBuilder.Entity<MonthlyRecapSnapshot>(e =>
        {
            e.HasIndex(r => new { r.Year, r.Month }).IsUnique();
            e.Property(r => r.PayloadJson).HasColumnType("LONGTEXT");
        });
    }
}

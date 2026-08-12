using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using TheCurrentCurrent.Api.Data;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
public class SitemapController(AppDbContext db, IMemoryCache cache) : ControllerBase
{
    private static readonly string[] MonthSlugs =
    [
        "january", "february", "march", "april", "may", "june",
        "july", "august", "september", "october", "november", "december"
    ];

    [HttpGet("/api/sitemap/recap")]
    public async Task<IActionResult> RecapSitemap()
    {
        const string key = "sitemap-recap";
        if (cache.TryGetValue(key, out string? cachedXml))
            return Content(cachedXml!, "application/xml");

        // The recap snapshots are exactly the months that have a recap page to link to
        var months = await db.MonthlyRecaps
            .AsNoTracking()
            .OrderBy(r => r.Year).ThenBy(r => r.Month)
            .Select(r => new { r.Year, r.Month })
            .ToListAsync();

        var now = DateTime.Now;
        var sb = new StringBuilder();
        sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        sb.AppendLine("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">");

        foreach (var m in months)
        {
            var slug = MonthSlugs[m.Month - 1];
            var isCurrent = m.Year == now.Year && m.Month == now.Month;
            sb.AppendLine($"  <url>");
            sb.AppendLine($"    <loc>https://theundercurrent.fm/recap/{m.Year}/{slug}</loc>");
            sb.AppendLine($"    <changefreq>{(isCurrent ? "daily" : "monthly")}</changefreq>");
            sb.AppendLine($"    <priority>{(isCurrent ? "0.8" : "0.6")}</priority>");
            sb.AppendLine($"  </url>");
        }

        sb.AppendLine("</urlset>");
        var xml = sb.ToString();
        cache.Set(key, xml, TimeSpan.FromHours(1));
        return Content(xml, "application/xml");
    }

    [HttpGet("/api/sitemap/songs")]
    public async Task<IActionResult> SongsSitemap()
    {
        const string key = "sitemap-songs";
        if (cache.TryGetValue(key, out string? cachedXml))
            return Content(cachedXml!, "application/xml");

        var songs = await db.Songs
            .Where(s => s.Title != null && s.Artist != null && s.Title != "" && s.Artist != "")
            .Select(s => new { s.Title, s.Artist })
            .ToListAsync();

        var sb = new StringBuilder();
        sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        sb.AppendLine("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">");

        var seen = new HashSet<string>();
        foreach (var song in songs)
        {
            var url = $"https://theundercurrent.fm/songs/{Slugify(song.Artist!)}/{Slugify(song.Title!)}";
            if (!seen.Add(url)) continue;
            sb.AppendLine($"  <url>");
            sb.AppendLine($"    <loc>{System.Security.SecurityElement.Escape(url)}</loc>");
            sb.AppendLine($"    <changefreq>monthly</changefreq>");
            sb.AppendLine($"    <priority>0.6</priority>");
            sb.AppendLine($"  </url>");
        }

        sb.AppendLine("</urlset>");
        var xml = sb.ToString();
        cache.Set(key, xml, TimeSpan.FromHours(6));
        return Content(xml, "application/xml");
    }

    [HttpGet("/api/sitemap/artists")]
    public async Task<IActionResult> ArtistsSitemap()
    {
        const string key = "sitemap-artists";
        if (cache.TryGetValue(key, out string? cachedXml))
            return Content(cachedXml!, "application/xml");

        var artists = await db.Artists
            .Where(a => a.Name != null && a.Name != "")
            .Select(a => a.Name)
            .Distinct()
            .ToListAsync();

        var sb = new StringBuilder();
        sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        sb.AppendLine("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">");

        var seen = new HashSet<string>();
        foreach (var name in artists)
        {
            if (string.IsNullOrEmpty(name)) continue;
            var url = $"https://theundercurrent.fm/artists/{Slugify(name)}";
            if (!seen.Add(url)) continue;
            sb.AppendLine($"  <url>");
            sb.AppendLine($"    <loc>{System.Security.SecurityElement.Escape(url)}</loc>");
            sb.AppendLine($"    <changefreq>monthly</changefreq>");
            sb.AppendLine($"    <priority>0.7</priority>");
            sb.AppendLine($"  </url>");
        }

        sb.AppendLine("</urlset>");
        var xml = sb.ToString();
        cache.Set(key, xml, TimeSpan.FromHours(6));
        return Content(xml, "application/xml");
    }

    private static string Slugify(string s)
    {
        var normalized = s.ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var c in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(c);
        }
        var result = sb.ToString();
        result = Regex.Replace(result, @"[^a-z0-9]+", "-");
        result = result.Trim('-');
        return result;
    }
}

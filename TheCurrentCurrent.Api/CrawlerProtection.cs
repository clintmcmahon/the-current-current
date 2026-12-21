using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Caching.Memory;

namespace TheCurrentCurrent.Api;

/// <summary>
/// Blocks known scrapers by user agent, challenges a known crawl pattern and rate limits the API per client IP. Search engines aren't
/// blocked: they need the API to render pages, and a 429 tells them to slow down.
/// </summary>
public static class CrawlerProtection
{
    // A page load makes at most about 7 API calls, so this allows a burst of roughly 17 pages and
    // then a sustained 17 pages a minute.
    private const int BurstRequests = 120;
    private const int RequestsPerPeriod = 10;
    private static readonly TimeSpan Period = TimeSpan.FromSeconds(5);

    // Keep in step with the-current-current-client/public/robots.txt
    private static readonly string[] BlockedUserAgents =
    [
        "GPTBot", "ClaudeBot", "anthropic-ai", "CCBot", "Bytespider", "Amazonbot",
        "meta-externalagent", "cohere-ai", "Diffbot", "ImagesiftBot", "omgili",
        "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "DataForSeoBot", "BLEXBot", "Scrapy",

        // Automated browsers, which don't read robots.txt and so aren't listed there
        "HeadlessChrome", "PhantomJS"
    ];

    private const string ChallengeCookie = "visitor_ok";

    private const string ChallengePage = $$"""
        <!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Undercurrent</title>
          <style>
            body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: center;
                   gap: 1rem; font: 16px system-ui, sans-serif; background: #111; color: #eee; }
            button { font: inherit; padding: .75rem 1.5rem; border: 0; border-radius: .5rem; background: #eee;
                     color: #111; cursor: pointer; }
          </style>
        </head>
        <body>
          <p>Automated traffic has been hitting this page.</p>
          <button type="button">Continue to Undercurrent</button>
          <script>
            document.querySelector('button').addEventListener('click', e => {
              if (!e.isTrusted) return
              document.cookie = '{{ChallengeCookie}}=1; path=/; max-age=31536000; samesite=lax; secure'
              location.reload()
            })
          </script>
        </body>
        </html>
        """;

    public static IServiceCollection AddCrawlerProtection(this IServiceCollection services)
    {
        // nginx proxies from this machine. Only loopback is trusted by default, so clients can't
        // choose their own rate limit key by sending the header themselves.
        services.Configure<ForwardedHeadersOptions>(o => o.ForwardedHeaders = ForwardedHeaders.XForwardedFor);

        return services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            {
                var client = ClientKey(context.Connection.RemoteIpAddress);

                // No client address means the proxy isn't forwarding one. Limiting on the proxy's
                // address would throttle every visitor together, so let the request through.
                if (client == null || !context.Request.Path.StartsWithSegments("/api"))
                    return RateLimitPartition.GetNoLimiter("unlimited");

                return RateLimitPartition.GetTokenBucketLimiter(client, _ => new TokenBucketRateLimiterOptions
                {
                    TokenLimit = BurstRequests,
                    TokensPerPeriod = RequestsPerPeriod,
                    ReplenishmentPeriod = Period,
                    QueueLimit = 0
                });
            });
            options.OnRejected = (context, _) =>
            {
                context.HttpContext.Response.Headers.RetryAfter =
                    ((int)Period.TotalSeconds).ToString(CultureInfo.InvariantCulture);
                LogRejection(context.HttpContext, "Rate limited");
                return ValueTask.CompletedTask;
            };
        });
    }

    public static IApplicationBuilder UseCrawlerProtection(this IApplicationBuilder app)
    {
        app.UseForwardedHeaders();

        app.Use(async (context, next) =>
        {
            var userAgent = context.Request.Headers.UserAgent.ToString();
            if (context.Request.Path != "/robots.txt"
                && BlockedUserAgents.Any(b => userAgent.Contains(b, StringComparison.OrdinalIgnoreCase)))
            {
                LogRejection(context, "Blocked crawler");
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            if (NeedsChallenge(context.Request, userAgent))
            {
                LogRejection(context, "Challenged");
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "text/html; charset=utf-8";
                context.Response.Headers.CacheControl = "no-store";
                await context.Response.WriteAsync(ChallengePage);
                return;
            }

            await next(context);
        });

        return app.UseRateLimiter();
    }

    // A crawler has been walking the sitemap since December 2026 from a new IP for every page, so
    // neither the rate limit nor an IP block can catch it. Every request looks the same: desktop
    // Chrome on Windows opening a song or artist page with no referrer. Real visitors who match,
    // such as someone opening a shared link, click once and the cookie lets them through after that.
    // Search engines don't match, because their user agents don't claim to be Windows.
    private static bool NeedsChallenge(HttpRequest request, string userAgent) =>
        (request.Path.StartsWithSegments("/artists") || request.Path.StartsWithSegments("/songs"))
        && string.IsNullOrEmpty(request.Headers.Referer)
        && userAgent.Contains("Windows NT", StringComparison.Ordinal)
        && userAgent.Contains("Chrome/", StringComparison.Ordinal)
        && !userAgent.Contains("Edg/", StringComparison.Ordinal)
        && !request.Cookies.ContainsKey(ChallengeCookie);

    private static string? ClientKey(IPAddress? address)
    {
        if (address == null || IPAddress.IsLoopback(address)) return null;
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        if (address.AddressFamily == AddressFamily.InterNetwork) return address.ToString();

        // One IPv6 customer usually holds a whole /64, so limit the block rather than the address
        return Convert.ToHexString(address.GetAddressBytes(), 0, 8);
    }

    // Once per client every 10 minutes, so a crawl is identifiable without flooding the log
    private static void LogRejection(HttpContext context, string reason)
    {
        var address = context.Connection.RemoteIpAddress;
        var cache = context.RequestServices.GetRequiredService<IMemoryCache>();
        var key = $"rejection-logged:{reason}:{ClientKey(address)}";
        if (cache.TryGetValue(key, out _)) return;
        cache.Set(key, true, TimeSpan.FromMinutes(10));

        context.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger(typeof(CrawlerProtection).FullName!)
            .LogWarning("{Reason}: {ClientIp} requesting {Path} as {UserAgent}",
                reason, address, context.Request.Path.Value, context.Request.Headers.UserAgent.ToString());
    }
}

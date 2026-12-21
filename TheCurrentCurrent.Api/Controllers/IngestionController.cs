using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using TheCurrentCurrent.Api.Services;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class IngestionController(
    IngestionService ingestionService,
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    ILogger<IngestionController> logger) : ControllerBase
{
    private static readonly TimeZoneInfo CentralTime =
        TimeZoneInfo.FindSystemTimeZoneById(
            OperatingSystem.IsWindows() ? "Central Standard Time" : "America/Chicago");

    // Controllers are created per request, so the running flag has to be shared
    private static int _rehydrating;

    [HttpGet("status")]
    public IActionResult GetStatus() => Ok(ingestionService.Status);

    [HttpPost("rehydrate")]
    public IActionResult Rehydrate(
        [FromHeader(Name = "X-Api-Key")] string? apiKey,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to)
    {
        if (!IsValidKey(apiKey)) return Unauthorized();

        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, CentralTime));
        var startDate = from ?? new DateOnly(2026, 5, 10);
        var endDate = to ?? today;

        if (startDate < IngestionService.LaunchDate || endDate > today || startDate > endDate)
            return BadRequest($"Dates must be in order and between {IngestionService.LaunchDate:yyyy-MM-dd} and {today:yyyy-MM-dd}");

        if (Interlocked.CompareExchange(ref _rehydrating, 1, 0) != 0)
            return Conflict("A rehydration is already running");

        _ = Task.Run(async () =>
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var svc = scope.ServiceProvider.GetRequiredService<IngestionService>();
                await svc.RehydrateDateRangeAsync(startDate, endDate, CancellationToken.None);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Rehydration from {From} to {To} failed", startDate, endDate);
            }
            finally
            {
                Interlocked.Exchange(ref _rehydrating, 0);
            }
        });

        return Accepted(new { message = $"Rehydrating {startDate} to {endDate} in background" });
    }

    // With no key configured nobody gets in, so a missing setting can't leave this open
    private bool IsValidKey(string? provided)
    {
        var expected = configuration["Ingestion:ApiKey"];
        return !string.IsNullOrWhiteSpace(expected)
            && !string.IsNullOrEmpty(provided)
            && CryptographicOperations.FixedTimeEquals(
                SHA256.HashData(Encoding.UTF8.GetBytes(provided)),
                SHA256.HashData(Encoding.UTF8.GetBytes(expected)));
    }
}

using Microsoft.AspNetCore.Mvc;
using TheCurrentCurrent.Api.Services;

namespace TheCurrentCurrent.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class IngestionController(IngestionService ingestionService, IServiceScopeFactory scopeFactory) : ControllerBase
{
    private static readonly TimeZoneInfo CentralTime =
        TimeZoneInfo.FindSystemTimeZoneById(
            OperatingSystem.IsWindows() ? "Central Standard Time" : "America/Chicago");

    [HttpGet("status")]
    public IActionResult GetStatus() => Ok(ingestionService.Status);

    [HttpPost("rehydrate")]
    public IActionResult Rehydrate([FromQuery] DateOnly? from, [FromQuery] DateOnly? to)
    {
        var startDate = from ?? new DateOnly(2026, 5, 10);
        var endDate = to ?? DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, CentralTime));

        _ = Task.Run(async () =>
        {
            using var scope = scopeFactory.CreateScope();
            var svc = scope.ServiceProvider.GetRequiredService<IngestionService>();
            await svc.RehydrateDateRangeAsync(startDate, endDate, CancellationToken.None);
        });

        return Accepted(new { message = $"Rehydrating {startDate} to {endDate} in background" });
    }
}

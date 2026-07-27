namespace TheCurrentCurrent.Api.Services;

public class IngestionBackgroundService(
    IServiceScopeFactory scopeFactory,
    ILogger<IngestionBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        // Give the app a moment to fully start
        await Task.Delay(TimeSpan.FromSeconds(5), ct);

        using var scope = scopeFactory.CreateScope();
        var ingestion = scope.ServiceProvider.GetRequiredService<IngestionService>();

        logger.LogInformation("Starting historical backfill");
        await ingestion.RunBackfillAsync(ct);

        // Re-ingest today every 30 minutes to keep current-day plays fresh
        while (!ct.IsCancellationRequested)
        {
            await Task.Delay(TimeSpan.FromMinutes(30), ct);

            using var dailyScope = scopeFactory.CreateScope();
            var dailyIngestion = dailyScope.ServiceProvider.GetRequiredService<IngestionService>();
            await dailyIngestion.IngestTodayAsync(ct);
        }
    }
}

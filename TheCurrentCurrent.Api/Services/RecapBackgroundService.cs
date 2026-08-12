namespace TheCurrentCurrent.Api.Services;

/// <summary>
/// Keeps the monthly recap snapshots up to date. Finished months are generated once —
/// on the first of the month for the month that just ended — and never recomputed, so the
/// recap pages read a stored payload the way a blog reads a published post. The in-progress
/// month is refreshed on an interval so the current recap still moves.
/// </summary>
public class RecapBackgroundService(
    IServiceScopeFactory scopeFactory,
    ILogger<RecapBackgroundService> logger) : BackgroundService
{
    // Regenerating one month costs well under a second, so the in-progress month can stay close
    // to live. This is also how quickly the finished month gets picked up on the first.
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(15);

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        // Let startup (and the first pass of ingestion) get going first
        await Task.Delay(TimeSpan.FromSeconds(30), ct);

        while (!ct.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var recaps = scope.ServiceProvider.GetRequiredService<RecapService>();

                // Picks up the month that just ended on the first of the month, plus any
                // historical month still missing while the ingestion backfill catches up.
                var generated = await recaps.GenerateMissingAsync(ct);
                if (generated > 0)
                    logger.LogInformation("Generated {Count} monthly recap snapshot(s)", generated);

                await recaps.RefreshCurrentMonthAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Monthly recap generation failed; retrying next cycle");
            }

            await Task.Delay(Interval, ct);
        }
    }
}

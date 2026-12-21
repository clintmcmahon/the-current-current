using Microsoft.EntityFrameworkCore;
using Serilog;
using TheCurrentCurrent.Api;
using TheCurrentCurrent.Api.Data;
using TheCurrentCurrent.Api.Services;

try
{
    Log.Logger = new LoggerConfiguration()
        .MinimumLevel.Information()
        .MinimumLevel.Override("Microsoft.AspNetCore", Serilog.Events.LogEventLevel.Warning)
        .Enrich.FromLogContext()
        .WriteTo.Console()
        .WriteTo.File(
            path: "logs/app-.log",
            rollingInterval: RollingInterval.Day,
            retainedFileCountLimit: 30,
            outputTemplate: "{Timestamp:yyyy-MM-dd HH:mm:ss} [{Level:u3}] {Message:lj}{NewLine}{Exception}")
        .CreateLogger();
}
catch
{
    Log.Logger = new LoggerConfiguration()
        .WriteTo.Console()
        .CreateLogger();
}

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("appsettings.local.json", optional: true, reloadOnChange: true);
builder.Host.UseSerilog();

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseMySql(connectionString, new MySqlServerVersion(new Version(8, 0, 0))));

builder.Services.AddHttpClient<TheCurrentApiClient>(client =>
{
    // Identify the crawler so MPR can reach us directly rather than just blocking it
    client.DefaultRequestHeaders.Add(
        "User-Agent",
        "TheUndercurrent/1.0 (+https://theundercurrent.fm; hello@theundercurrent.fm)");
    client.Timeout = TimeSpan.FromSeconds(30);
});

builder.Services.AddScoped<IngestionService>();
builder.Services.AddHostedService<IngestionBackgroundService>();

builder.Services.AddScoped<RecapService>();
builder.Services.AddHostedService<RecapBackgroundService>();

builder.Services.AddMemoryCache();
builder.Services.AddSingleton<SlugIndex>();
builder.Services.AddSingleton<AnnualRankIndex>();
builder.Services.AddCrawlerProtection();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? ["http://localhost:5173"])
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    dbContext.Database.Migrate();
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCrawlerProtection();
app.UseCors();
app.UseAuthorization();
app.MapControllers();

app.UseDefaultFiles();
app.UseStaticFiles();
app.MapFallbackToFile("index.html");

app.Run();

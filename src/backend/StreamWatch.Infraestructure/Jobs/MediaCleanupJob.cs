using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Core.Enums;
using StreamWatch.Infraestructure.Persistence;

namespace StreamWatch.Infraestructure.Services;

public class MediaCleanupJob
{
    private readonly ApplicationDbContext _context;
    private readonly IStorageService _storage;
    private readonly IBackgroundService _backgroundService;
    private readonly ILogger<MediaCleanupJob> _logger;

    public MediaCleanupJob(ApplicationDbContext context, IStorageService storage, ILogger<MediaCleanupJob> logger, IBackgroundService backgroundService)
    {
        _context = context;
        _storage = storage;
        _logger = logger;
        _backgroundService = backgroundService;
    }

    // Master job
    public async Task CleanExpiredFiles()
    {
        var now = DateTime.UtcNow;

        var expiredMedias = await _context.Media
            .Where(x => x.ExpiresAt != null && x.ExpiresAt <= now)
            .Select(x => x.Id)
            .ToListAsync();

        foreach (var mediaId in expiredMedias)
        {
            _backgroundService.Enqueue(() => DeleteMedia(mediaId));
        }
    }
    
    [AutomaticRetry(Attempts = 5, DelaysInSeconds = new[] { 10, 30, 60, 60, 60 })]
    public async Task DeleteMedia(Guid mediaId)
    {
        var media = await _context.Media.Include(x => x.Subtitle)
            .SingleOrDefaultAsync(x => x.Id == mediaId && x.ExpiresAt <= DateTime.UtcNow);
        if (media == null) return;

        // Retain the keys for the next Hangfire attempt if any deletion fails.
        var keys = new[] { media.FileName, media.ThumbnailFileName, media.Subtitle?.FileName };
        foreach (var key in keys.Distinct())
        {
            if (!string.IsNullOrEmpty(key)) await _storage.DeleteAsync(key);
        }
        _context.Media.Remove(media);
        await _context.SaveChangesAsync();
        _logger.LogInformation("Removed expired media {MediaId}", mediaId);
    }
}

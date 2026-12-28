using Microsoft.EntityFrameworkCore;
using StreamWatch.Core.Entities;

namespace StreamWatch.Application.Common.Interfaces;

public interface IApplicationDbContext
{
    
    DbSet<Category> Categories { get; }
    DbSet<Friendship> Friendships { get; }
    DbSet<Media> Media { get; }
    DbSet<Notification> Notifications { get; }
    DbSet<Ban> Bans { get; }
    DbSet<Report> Reports {get; }
    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
    DbSet<MediaSubtitle> MediaSubtitles { get; }
}

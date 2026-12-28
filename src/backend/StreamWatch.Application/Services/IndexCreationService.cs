using Microsoft.Extensions.Hosting;
using Redis.OM;
using StreamWatch.Core.Cache;

namespace StreamWatch.Application.Services;

public class IndexCreationService(RedisConnectionProvider provider) : IHostedService
{
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        await provider.Connection.CreateIndexAsync(typeof(RoomCache));
        await provider.Connection.CreateIndexAsync(typeof(UserSessionCache));

        // With the single SignalR host, connections from a previous process are no longer live.
        var sessions = provider.RedisCollection<UserSessionCache>();
        var stale = await sessions.ToListAsync(cancellationToken);
        if (stale.Count > 0) await sessions.DeleteAsync(stale);

        var rooms = provider.RedisCollection<RoomCache>();
        foreach (var room in await rooms.Where(x => x.UsersCount > 0).ToListAsync(cancellationToken))
        {
            room.UsersCount = 0;
            room.ResetVotes();
            room.EmptySince = DateTimeOffset.UtcNow;
            room.IsPaused = true;
            room.PlaybackVersion++;
            await rooms.UpdateAsync(room);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}

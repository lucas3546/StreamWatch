using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;

namespace StreamWatch.Api.Hubs;

public sealed class RoomConnections
{
    private readonly ConcurrentDictionary<string, HubCallerContext> _connections = new();

    public void Track(HubCallerContext context) => _connections[context.ConnectionId] = context;

    public void Remove(string connectionId) => _connections.TryRemove(connectionId, out _);

    public void Abort(string connectionId)
    {
        if (_connections.TryRemove(connectionId, out var context))
            context.Abort();
    }
}

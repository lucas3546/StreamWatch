using Microsoft.EntityFrameworkCore;
using StackExchange.Redis;
using Redis.OM;
using Redis.OM.Contracts;
using Redis.OM.Searching;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Core.Cache;
using StreamWatch.Core.Constants;
using StreamWatch.Core.Enums;
using StreamWatch.Core.Entities;

namespace StreamWatch.Infraestructure.Repositories;


public class RoomRepository : IRoomRepository
{
    private readonly IDatabase _database;
    private readonly IRedisCollection<RoomCache> _rooms;
    private readonly IRedisCollection<RoomBlockedUsers> _blockedUsers;
    private readonly ICurrentUserService _user;

    public RoomRepository(RedisConnectionProvider provider, ICurrentUserService currentUser, IConnectionMultiplexer redis)
    {
        _database = redis.GetDatabase();
        _rooms = (RedisCollection<RoomCache>)provider.RedisCollection<RoomCache>();
        _blockedUsers = provider.RedisCollection<RoomBlockedUsers>();
        _user = currentUser;
    }

    // Serialize read-modify-write operations across hub calls, HTTP requests and cleanup.
    public async Task<IAsyncDisposable> LockAsync(string roomId, CancellationToken ct = default)
    {
        var key = $"StreamWatch:room-lock:{roomId}";
        var token = Guid.NewGuid().ToString();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        while (!await _database.LockTakeAsync(key, token, TimeSpan.FromSeconds(30)))
            await Task.Delay(Random.Shared.Next(15, 50), timeout.Token);

        return new RoomLock(_database, key, token);
    }

    private sealed class RoomLock(IDatabase database, string key, string token) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync() => await database.LockReleaseAsync(key, token);
    }

    public async Task<RoomCache?> GetByIdAsync(string id, CancellationToken ct = default)
        => await _rooms.FindByIdAsync(id);

    public async Task<IReadOnlyList<BlockedRoomUser>> GetBlockedUsersAsync(string roomId)
    {
        var blocks = await _blockedUsers.FindByIdAsync(roomId);
        return blocks?.Users ?? [];
    }

    public async Task<bool> IsUserBlockedAsync(string roomId, string accountId)
    {
        var users = await GetBlockedUsersAsync(roomId);
        return users.Any(user => user.AccountId == accountId);
    }

    public async Task BlockUserAsync(string roomId, BlockedRoomUser user)
    {
        var blocks = await _blockedUsers.FindByIdAsync(roomId);
        if (blocks == null)
        {
            await _blockedUsers.InsertAsync(new RoomBlockedUsers { RoomId = roomId, Users = [user] });
            return;
        }

        if (blocks.Users.Exists(blocked => blocked.AccountId == user.AccountId)) return;

        blocks.Users.Add(user);
        await _blockedUsers.UpdateAsync(blocks);
    }

    public async Task UnblockUserAsync(string roomId, string accountId)
    {
        var blocks = await _blockedUsers.FindByIdAsync(roomId);
        if (blocks == null || blocks.Users.RemoveAll(user => user.AccountId == accountId) == 0) return;

        if (blocks.Users.Count == 0)
            await _blockedUsers.DeleteAsync(blocks);
        else
            await _blockedUsers.UpdateAsync(blocks);
    }

    public async Task<string> SaveAsync(RoomCache room, CancellationToken ct = default)
    {
        var roomId = await _rooms.InsertAsync(room);
        
        return roomId.Replace("RoomCache:", "");
    }
    
    public async Task UpdateAsync(RoomCache room, CancellationToken ct = default)
    {
        await _rooms.UpdateAsync(room);
    }

    public async Task DeleteAsync(RoomCache room, CancellationToken ct = default)
    {
        await _rooms.DeleteAsync(room);
    }

    public async Task DeleteAsync(IEnumerable<RoomCache> rooms, CancellationToken ct = default)
    {
        await _rooms.DeleteAsync(rooms);
    }

    public async Task<IEnumerable<RoomCache>> GetAllAsync(CancellationToken ct = default) => await _rooms.ToListAsync();
    
    public async Task<IEnumerable<RoomCache>> GetLedRoomsAsync(string userId) =>
        await _rooms.Where(room => room.LeaderAccountId == userId).ToListAsync();

    public async Task<int> CountAsync(CancellationToken ct = default) => await _rooms.CountAsync();

    public async Task<IEnumerable<RoomCache>> GetByCategoryAsync(string id) =>
        await _rooms.Where(room => room.Category == id).ToListAsync();

    public async Task<IEnumerable<RoomCache>> GetPagedAsync(
        int pageNumber,
        int pageSize,
        string category,
        bool includeNswf,
        RoomOrderBy orderBy,
        CancellationToken ct = default)
    {
        var query = _rooms.AsQueryable();

        if(_user.Role == Roles.User) //Normal users only can view public rooms
        {
            query = query.Where(r => r.IsPublic);
        }

        if (category != Category.All)
        {
            query = query.Where(r => r.Category == category);
        }

        if (!includeNswf)
        {
            query = query.Where(r => r.Category != Category.Restricted);
        }

        query = orderBy switch
        {
            RoomOrderBy.Recent     => query.OrderByDescending(r => r.CreatedAt),
            RoomOrderBy.MostUsers  => query.OrderByDescending(r => r.UsersCount),
            RoomOrderBy.DateAsc    => query.OrderBy(r => r.CreatedAt),
            RoomOrderBy.DateDesc   => query.OrderByDescending(r => r.CreatedAt),
            _                      => query.OrderByDescending(r => r.CreatedAt)
        };

        query = query.Skip((pageNumber - 1) * pageSize)
            .Take(pageSize);

        return await query.ToListAsync(ct);
    }

    public async Task<IEnumerable<RoomCache>> GetEmptyRooms()
    {
        return await _rooms.Where(x =>x.UsersCount == 0).ToListAsync();
    }
    
        
}

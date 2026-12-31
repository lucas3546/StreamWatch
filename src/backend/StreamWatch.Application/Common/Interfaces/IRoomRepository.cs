using StreamWatch.Core.Cache;
using StreamWatch.Core.Enums;

namespace StreamWatch.Application.Common.Interfaces;

public interface IRoomRepository
{
    Task<IAsyncDisposable> LockAsync(string roomId, CancellationToken ct = default);
    Task<IAsyncDisposable> LockCategoryAsync(string id) => LockAsync("category:" + id.ToUpperInvariant());
    Task<IEnumerable<RoomCache>> GetByCategoryAsync(string id);
    Task<RoomCache?> GetByIdAsync(string id, CancellationToken ct = default);
    Task<IReadOnlyList<BlockedRoomUser>> GetBlockedUsersAsync(string roomId);
    Task<bool> IsUserBlockedAsync(string roomId, string accountId);
    // Callers hold the room lock when changing its block list.
    Task BlockUserAsync(string roomId, BlockedRoomUser user);
    Task UnblockUserAsync(string roomId, string accountId);
    Task<string> SaveAsync(RoomCache room, CancellationToken ct = default);
    Task UpdateAsync(RoomCache room, CancellationToken ct = default);
    Task DeleteAsync(RoomCache room, CancellationToken ct = default);
    Task DeleteAsync(IEnumerable<RoomCache> rooms, CancellationToken ct = default);
    Task<IEnumerable<RoomCache>> GetAllAsync(CancellationToken ct = default);

    Task<IEnumerable<RoomCache>> GetEmptyRooms();

    Task<IEnumerable<RoomCache>> GetPagedAsync(int pageNumber, int pageSize, string category, bool includeNswf, RoomOrderBy orderBy, CancellationToken ct = default);
        
    Task<IEnumerable<RoomCache>> GetLedRoomsAsync(string userId);
    Task<int> CountAsync(CancellationToken ct = default);
}
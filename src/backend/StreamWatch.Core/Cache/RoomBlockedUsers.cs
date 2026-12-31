using Redis.OM.Modeling;

namespace StreamWatch.Core.Cache;

// Keep this document separate from room state sent to participants.
[Document(StorageType = StorageType.Json, Prefixes = new[] { "RoomBlockedUsers" })]
public class RoomBlockedUsers
{
    [RedisIdField]
    public required string RoomId { get; set; }

    public List<BlockedRoomUser> Users { get; set; } = [];
}

public record BlockedRoomUser(string AccountId, string UserName);

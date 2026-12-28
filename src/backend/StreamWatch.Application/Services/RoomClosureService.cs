using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Core.Errors;

namespace StreamWatch.Application.Services;

public class RoomClosureService(IRoomRepository rooms, IUserSessionRepository sessions,
    IRealtimeMessengerService messenger)
{
    public Task<Result> CloseAsync(string roomId) => CloseAsync(roomId, null);

    // The caller holds the category lock through the database deletion.
    public async Task CloseCategoryRoomsAsync(string categoryId)
    {
        foreach (var room in await rooms.GetByCategoryAsync(categoryId))
            await CloseAsync(room.Id.ToString(), categoryId);
    }

    private async Task<Result> CloseAsync(string roomId, string? categoryId)
    {
        await using var lease = await rooms.LockAsync(roomId);
        var room = await rooms.GetByIdAsync(roomId);
        if (room == null)
            return categoryId == null ? Result.Failure(new NotFoundError("Not found")) : Result.Success();

        // A room may have moved to another category since the initial lookup.
        if (categoryId != null && room.Category != categoryId) return Result.Success();

        foreach (var session in await sessions.GetUsersFromRoomAsync(roomId))
            await sessions.Remove(session);

        // Keep the room available for a retry if notification fails.
        await messenger.SendToGroupAsync(roomId, "RoomClosed", roomId);
        await rooms.DeleteAsync(room);
        return Result.Success();
    }
}

using Microsoft.Extensions.Logging;
using StreamWatch.Application.Common.Interfaces;

namespace StreamWatch.Infraestructure.Jobs;

public class RoomsCleanupJob
{
    private readonly IRoomRepository _roomRepository;
    private readonly ILogger<RoomsCleanupJob> _logger;

    public RoomsCleanupJob(IRoomRepository repo, ILogger<RoomsCleanupJob> logger)
    {
        _roomRepository = repo;
        _logger = logger;
    }

    public async Task RemoveEmptyRooms()
    {
        var cutoff = DateTimeOffset.UtcNow.AddMinutes(-5);
        foreach (var candidate in await _roomRepository.GetEmptyRooms())
        {
            if (candidate.IsPermanent || candidate.EmptySince is null || candidate.EmptySince > cutoff) continue;

            var id = candidate.Id.ToString();
            await using var lease = await _roomRepository.LockAsync(id);
            var room = await _roomRepository.GetByIdAsync(id);
            if (room is { IsPermanent: false, UsersCount: 0 } && room.EmptySince <= cutoff)
            {
                await _roomRepository.DeleteAsync(room);
                _logger.LogInformation("Removed empty room {RoomId}", id);
            }
        }
    }
}

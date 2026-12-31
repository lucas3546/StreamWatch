using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.Mvc;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using StreamWatch.Core.Cache;
using StreamWatch.Core.Constants;

namespace StreamWatch.Api.Hubs;

public class StreamWatchHub : Hub
{
    private const string JoinedRoom = "JoinedRoom";
    private readonly IRoomRepository _rooms;
    private readonly ICurrentUserService _currentUserService;
    private readonly IUserSessionService _userSessionService;
    private readonly IRoomService _roomService;
    private readonly RoomConnections _connections;


    public StreamWatchHub(IUserSessionService userSessionService, IRoomService roomService, ICurrentUserService currentUserService, IRoomRepository rooms,
        RoomConnections connections)
    {
        _rooms = rooms;
        _connections = connections;
        _userSessionService = userSessionService;
        _roomService = roomService;
        _currentUserService = currentUserService;
    }

    public override async Task OnConnectedAsync()
    {
        var role = _currentUserService.Role;
        if (role == Roles.Mod || role == Roles.Admin)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, "Moderation");
        }

        await base.OnConnectedAsync();
    }

    public async Task JoinRoomCreatedCategoryGroup(string category, [FromServices] ICategoryService categories)
    {
        if (string.IsNullOrWhiteSpace(category) || category.Length > 32) throw new HubException("Invalid category");
        var id = await categories.ResolveIdAsync(category, allowAll: true);
        if (id == null) throw new HubException("Invalid category");
        var group = $"RoomCreated:{id}";
        await Groups.AddToGroupAsync(Context.ConnectionId, group);
        Context.Items[group.ToUpperInvariant()] = group;
    }

    public async Task LeaveRoomCreatedCategoryGroup(string category)
    {
        // The category may have been deleted since the subscription.
        var key = $"RoomCreated:{category}".ToUpperInvariant();
        if (Context.Items.Remove(key, out var value) && value is string group)
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, group);
    }

    [Authorize]
    public long ServerTime() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    [Authorize]
    public async Task ConnectToRoom(string roomId, string? previousConnectionId)
    {
        if (!Ulid.TryParse(roomId, out var id) || id.ToString() != roomId)
        {
            throw new HubException("Invalid roomId");
        }

        if (Context.Items.TryGetValue(JoinedRoom, out var joined) && !Equals(joined, roomId))
        {
            throw new HubException("Already connected to another room");
        }

        var userId = Context.UserIdentifier ?? throw new HubException("Missing account");
        var name = _currentUserService.Name ?? throw new HubException("Missing username");
        var connectionId = Context.ConnectionId;
        await using var lease = await _rooms.LockAsync(roomId, Context.ConnectionAborted);
        var room = await _roomService.GetRoomByIdAsync(roomId) ?? throw new HubException("Room not found");
        if (await _rooms.IsUserBlockedAsync(roomId, userId))
            throw new HubException("ROOM_BLOCKED");

        var session = await _userSessionService.GetUserSessionInRoomAsync(roomId, userId);
        if (session != null && session.ConnectionId != connectionId && session.ConnectionId != previousConnectionId)
        {
            throw new HubException("USER_ALREADY_IN_ROOM");
        }

        if (session == null || session.ConnectionId != connectionId)
        {
            if (session != null)
            {
                // A reconnect may arrive before the old transport times out.
                await Groups.RemoveFromGroupAsync(session.ConnectionId, roomId);
                await _userSessionService.RemoveSessionAsync(session.ConnectionId);
            }

            var result = await _userSessionService.CreateSessionAsync(new CreateSessionRequest(
                name, userId, _currentUserService.ProfilePicUrl, roomId, connectionId)
            {
                EnteredAt = session?.EnteredAt
            });
            if (!result.IsSuccess)
            {
                throw new HubException(result.Error?.Message);
            }

            if (session == null)
            {
                if (room.CreatedByAccountId == userId || room.UsersCount == 0)
                {
                    await _roomService.ChangeRoomLeader(userId, room);
                    await BroadcastPlayback(room);
                }
                await _roomService.IncrementUserCount(room);
                await Clients.Group(roomId).SendAsync("ReceiveMessage", new RoomMessageModel(true, $"{name} has joined the room"));
                await Clients.Group(roomId).SendAsync("NewUserJoined", new BasicUserRoomModel(userId, name, _currentUserService.ProfilePicUrl));
            }
        }

        Context.Items[JoinedRoom] = roomId;
        _connections.Track(Context);
        await Groups.AddToGroupAsync(connectionId, roomId);
        var users = await _userSessionService.GetUsersFromRoomAsync(roomId);

        room.Subtitle = await _roomService.GetCurrentSubtitleAsync(room);
        await Clients.Caller.SendAsync("RoomJoined", room,
            users.OrderBy(x => x.EnteredAt).Select(x => new BasicUserRoomModel(x.UserId, x.UserName, x.ProfilePicName)).ToArray());
    }

    [Authorize]
    public async Task KickRoomUser(string roomId, string accountId)
    {
        await using var lease = await LockRoomForModeration(roomId);
        var room = await RequireRoomLeader(roomId);
        if (accountId == room.LeaderAccountId)
            throw new HubException("You cannot block yourself.");

        var session = await _userSessionService.GetUserSessionInRoomAsync(roomId, accountId);
        if (session == null)
            throw new HubException("This user is no longer in the room.");

        await _rooms.BlockUserAsync(roomId, new BlockedRoomUser(accountId, session.UserName));

        try
        {
            await Groups.RemoveFromGroupAsync(session.ConnectionId, roomId);
            var removed = await _userSessionService.RemoveSessionAsync(session.ConnectionId);
            if (!removed.IsSuccess)
                throw new HubException("Could not remove the room session.");

            await _roomService.DecreaseUserCount(room, accountId);
            await Clients.Client(session.ConnectionId).SendAsync("RoomBlocked", roomId);
            await Clients.Group(roomId).SendAsync("UserLeftRoom", accountId);
        }
        finally
        {
            _connections.Abort(session.ConnectionId);
        }
    }

    [Authorize]
    public async Task<BlockedRoomUser[]> GetBlockedRoomUsers(string roomId)
    {
        await using var lease = await LockRoomForModeration(roomId);
        await RequireRoomLeader(roomId);
        var blockedUsers = await _rooms.GetBlockedUsersAsync(roomId);
        return blockedUsers.OrderBy(user => user.UserName).ThenBy(user => user.AccountId).ToArray();
    }

    [Authorize]
    public async Task UnblockRoomUser(string roomId, string accountId)
    {
        await using var lease = await LockRoomForModeration(roomId);
        await RequireRoomLeader(roomId);
        await _rooms.UnblockUserAsync(roomId, accountId);
    }

    private Task<IAsyncDisposable> LockRoomForModeration(string roomId)
    {
        if (!Ulid.TryParse(roomId, out var id) || id.ToString() != roomId)
            throw new HubException("Invalid roomId");

        return _rooms.LockAsync(roomId, Context.ConnectionAborted);
    }

    private async Task<RoomCache> RequireRoomLeader(string roomId)
    {
        await RequireSession(roomId);
        var room = await _roomService.GetRoomByIdAsync(roomId) ?? throw new HubException("Room not found");
        if (room.LeaderAccountId != Context.UserIdentifier)
            throw new HubException("Only the room leader can manage blocked users.");

        return room;
    }

    [Authorize]
    public async Task SetPlaylistVote(SetPlaylistVoteRequest request)
    {
        if (!Ulid.TryParse(request.RoomId, out _)) throw new HubException("Invalid room");
        await using var lease = await _rooms.LockAsync(request.RoomId, Context.ConnectionAborted);
        await RequireSession(request.RoomId);
        var result = await _roomService.SetVoteAsync(request);
        if (!result.IsSuccess) throw new HubException(result.Error?.Message);
    }

    [Authorize]
    public async Task<bool> ChangeVideoRoomFromPlaylistItem(ChangeVideoFromPlaylistItemRequest request)
    {
        request.ValidateModel();
        await using var lease = await _rooms.LockAsync(request.RoomId, Context.ConnectionAborted);
        await RequireSession(request.RoomId);
        var result = await _roomService.ChangeVideoFromPlaylistItemAsync(request);
        if (!result.IsSuccess)
        {
            throw new HubException(result.Error?.Message);
        }

        if (result.Data!.VideoRevision == request.VideoRevision) return false;
        await BroadcastPlayback(result.Data, changedVideo: true);
        return true;
    }

    [Authorize]
    public async Task RequestCurrentTimestampToOwner(string roomId)
    {
        if (!Ulid.TryParse(roomId, out _))
        {
            throw new HubException("Invalid roomId");
        }

        await RequireSession(roomId);
        var room = await _roomService.GetRoomByIdAsync(roomId) ?? throw new HubException("Room not found");
        var leader = await _userSessionService.GetUserSessionInRoomAsync(roomId, room.LeaderAccountId);
        if (leader == null)
        {
            throw new HubException("Leader not connected");
        }

        await Clients.Client(leader.ConnectionId).SendAsync("RefreshVideoState", roomId);
    }

    [Authorize]
    public async Task UpdateVideoState(UpdateVideoStateRequest request)
    {
        request.ValidateModel();
        await using var lease = await _rooms.LockAsync(request.RoomId, Context.ConnectionAborted);
        await RequireSession(request.RoomId);
        var result = await _roomService.UpdateVideoStateAsync(request);
        if (!result.IsSuccess)
        {
            throw new HubException(result.Error?.Message);
        }

        await BroadcastPlayback(result.Data!);
    }

    private async Task RequireSession(string roomId)
    {
        var session = await _userSessionService.GetUserSessionAsync(Context.ConnectionId);
        if (session == null || session.RoomId != roomId || session.UserId != Context.UserIdentifier)
        {
            throw new HubException("Not connected to this room");
        }
    }

    private Task BroadcastPlayback(RoomCache room, bool changedVideo = false)
    {
        var playback = new
        {
            room.Id,
            room.LeaderAccountId,
            room.PlaylistItemId,
            room.PlaybackVersion,
            room.VideoRevision,
            room.VideoUrl,
            room.VideoProvider,
            room.ThumbnailUrl,
            room.CurrentVideoTime,
            room.LastLeaderUpdateTime,
            room.IsPaused,
            room.MediaId
        };
        // Ordinary timing updates must not overwrite subtitles refreshed during a reconnect.
        if (!changedVideo) return Clients.Group(room.Id.ToString()).SendAsync("RoomVideoStateUpdated", playback);
        return Clients.Group(room.Id.ToString()).SendAsync("RoomVideoStateUpdated", new
        {
            playback.Id, playback.LeaderAccountId, playback.PlaylistItemId, playback.PlaybackVersion,
            playback.VideoRevision, playback.VideoUrl, playback.VideoProvider, playback.ThumbnailUrl,
            playback.CurrentVideoTime, playback.LastLeaderUpdateTime, playback.IsPaused, playback.MediaId,
            room.Subtitle, room.Title, room.IsTitleAutomatic, room.VotingRound, room.Votes
        });
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        _connections.Remove(Context.ConnectionId);
        try
        {
            var session = await _userSessionService.GetUserSessionAsync(Context.ConnectionId);
            if (session == null)
            {
                return;
            }

            var roomId = session.RoomId;
            await using var lease = await _rooms.LockAsync(roomId);
            var removed = await _userSessionService.RemoveSessionAsync(Context.ConnectionId);
            if (!removed.IsSuccess)
            {
                return;
            }

            var room = await _roomService.GetRoomByIdAsync(roomId);
            if (room == null)
            {
                return;
            }

            await _roomService.DecreaseUserCount(room, session.UserId);
            await Clients.Group(roomId).SendAsync("UserLeftRoom", session.UserId);
            await Clients.Group(roomId).SendAsync("ReceiveMessage", new RoomMessageModel(true, $"{session.UserName} has left the room"));

            if (session.UserId != room.LeaderAccountId)
            {
                return;
            }

            var oldest = await _userSessionService.GetOldestUserSessionFromRoomAsync(roomId);
            if (oldest == null)
            {
                return;
            }

            await _roomService.ChangeRoomLeader(oldest.UserId, room);
            await BroadcastPlayback(room);
            await Clients.Group(roomId).SendAsync("ReceiveMessage", new RoomMessageModel(true, $"{oldest.UserName} is the new leader"));
        }
        finally
        {
            await base.OnDisconnectedAsync(exception);
        }
    }
}

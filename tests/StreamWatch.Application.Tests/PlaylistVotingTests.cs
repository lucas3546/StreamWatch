using Microsoft.Extensions.Logging.Abstractions;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Services;
using StreamWatch.Core.Cache;
using StreamWatch.Core.Enums;
using Xunit;
using StreamWatch.Application.Common.Interfaces.Events;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.SignalR;
using Redis.OM;
using StackExchange.Redis;
using StreamWatch.Api.Hubs;
using StreamWatch.Infraestructure.Repositories;

public class PlaylistVotingTests
{
    private readonly RoomCache room = new()
    {
        Id = Ulid.NewUlid(),
        CommunityVoting = true,
        LeaderAccountId = "leader",
        UsersCount = 4,
        PlaylistItemId = "b",
        PlaylistVideoItems = new[] { "a", "b", "c", "d" }.Select(id =>
            new PlaylistVideoItem(id, id, "", "YouTube", "leader", "Leader") { Id = id }).ToList()
    };

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task CreateAndEditRoom(bool enabled)
    {
        // Creating a YouTube room uses the real metadata lookup with its offline fallback.
        Assert.SkipUnless(Environment.GetEnvironmentVariable("STREAMWATCH_TEST_ROOM_CREATE") == "1",
            "Set STREAMWATCH_TEST_ROOM_CREATE=1 to exercise YouTube room creation.");
        var services = new Services(room, "leader");
        var service = new RoomService(null!, services, services, services, null!, null!,
            NullLogger<RoomService>.Instance, services, services);
        var result = await service.CreateRoomAsync(new CreateRoomRequest
        {
            Category = "Movies", Provider = RoomVideoProvider.YouTube,
            VideoUrl = "https://youtu.be/abcdefghijk", CommunityVoting = enabled
        });
        Assert.True(result.IsSuccess);
        Assert.Equal(enabled, services.Created!.CommunityVoting);
        var update = await service.UpdateRoomAsync(new UpdateRoomRequest
        {
            Id = room.Id.ToString(), Category = "Movies", IsPublic = false,
            CommunityVoting = !enabled
        });
        Assert.True(update.IsSuccess);
        Assert.Equal(!enabled, services.Created.CommunityVoting);
    }

    [Fact]
    public void VotingIsExclusiveAndIdempotent()
    {
        Assert.False(room.SetVote("leader", 0, "a"));
        Assert.False(room.SetVote("member", 0, "b"));
        Assert.False(room.SetVote("member", 0, "unknown"));
        Assert.True(room.SetVote("member", 0, "a"));
        Assert.True(room.SetVote("member", 0, "a"));
        Assert.True(room.SetVote("member", 0, "d"));
        Assert.Equal(new PlaylistVote("member", "d"), Assert.Single(room.Votes));
        Assert.True(room.SetVote("member", 0, null));
        Assert.Empty(room.Votes);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void UnvotedPlaybackStopsAtEnd(bool community)
    {
        room.CommunityVoting = community;
        Assert.Equal("c", room.NextVideo()?.Id);
        room.PlaylistItemId = "d";
        Assert.Null(room.NextVideo());
        Assert.Equal(community, room.SetVote("member", 0, "a"));
        Assert.Equal(community ? "a" : null, room.NextVideo()?.Id);
    }

    [Fact]
    public void TiesFollowForwardOrderThenWrap()
    {
        room.SetVote("1", 0, "a");
        room.SetVote("2", 0, "d");
        Assert.Equal("d", room.NextVideo()?.Id);
        room.SetVote("3", 0, "c");
        Assert.Equal("c", room.NextVideo()?.Id);
        room.SetVote("3", 0, "a");
        Assert.Equal("a", room.NextVideo()?.Id);
    }

    private RoomService Service(string userId)
    {
        var services = new Services(room, userId);
        return new RoomService(null!, services, services, services, null!, null!,
            NullLogger<RoomService>.Instance, null!, services);
    }

    [Theory]
    [InlineData(null, "d")]
    [InlineData("a", "a")]
    public async Task TransitionRejectsDuplicatesAndLateVotes(string? manual, string expected)
    {
        var id = room.Id.ToString();
        var leader = Service("leader");
        var member = Service("member");
        var vote = new SetPlaylistVoteRequest(id, 0, "d");
        Assert.True((await member.SetVoteAsync(vote)).IsSuccess);
        var request = new ChangeVideoFromPlaylistItemRequest { RoomId = id, PlaylistItemId = manual, VideoRevision = 0 };
        Assert.False((await member.ChangeVideoFromPlaylistItemAsync(request)).IsSuccess);
        Assert.True((await leader.ChangeVideoFromPlaylistItemAsync(request)).IsSuccess);
        Assert.Equal(expected, room.PlaylistItemId);
        Assert.False(room.IsPaused);
        Assert.False((await leader.ChangeVideoFromPlaylistItemAsync(request)).IsSuccess);
        Assert.False((await member.SetVoteAsync(vote)).IsSuccess);
        Assert.Empty(room.Votes);
        Assert.Equal(1, room.VideoRevision);
    }

    [Fact]
    public async Task MembershipAndModeChangesClearIneligibleVotes()
    {
        var leader = Service("leader");
        room.SetVote("1", 0, "a");
        room.SetVote("2", 0, "d");
        room.SetVote("3", 0, "d");
        await leader.DecreaseUserCount(room, "1");
        await leader.ChangeRoomLeader("2", room);
        Assert.Equal("3", Assert.Single(room.Votes).UserId);
        var id = room.Id.ToString();
        Assert.False((await leader.UpdateVotingAsync(id, false)).IsSuccess);
        var promoted = Service("2");
        Assert.True((await promoted.UpdateVotingAsync(id, false)).IsSuccess);
        Assert.Empty(room.Votes);
        Assert.False(room.SetVote("3", room.VotingRound, "d"));
        Assert.True((await promoted.UpdateVotingAsync(id, true)).IsSuccess);
        Assert.False(room.SetVote("3", 0, "d"));
        Assert.True(room.SetVote("3", room.VotingRound, "d"));
    }

    [Fact]
    public async Task ConcurrentHubVotesAndTransitions()
    {
        var endpoint = Environment.GetEnvironmentVariable("STREAMWATCH_TEST_REDIS");
        Assert.SkipWhen(string.IsNullOrEmpty(endpoint), "Set STREAMWATCH_TEST_REDIS to a Redis Stack instance with room and session indexes.");
        using var redis = await ConnectionMultiplexer.ConnectAsync(endpoint);
        var provider = new RedisConnectionProvider(redis);
        var leader = new Services(room, room.LeaderAccountId);
        var rooms = new RoomRepository(provider, leader, redis);
        var sessions = new UserSessionRepository(provider, leader);
        var created = new List<UserSessionCache>();
        room.Title = "Voting test";
        room.VideoUrl = "b";
        room.VideoProvider = "YouTube";
        room.CreatedByAccountId = leader.Id;
        var token = TestContext.Current.CancellationToken;
        var id = await rooms.SaveAsync(room, token);
        try
        {
            var led = await rooms.GetLedRoomsAsync(leader.Id);
            Assert.Contains(led, item => item.Id == room.Id && item.CommunityVoting);
            var voters = new List<StreamWatchHub>();
            for (var i = 0; i < 6; i++)
            {
                var user = new Services(room, Guid.NewGuid().ToString());
                var session = new UserSessionCache
                {
                    UserId = user.Id, UserName = user.Id, ConnectionId = Guid.NewGuid().ToString(), RoomId = id
                };
                var repository = new RoomRepository(provider, user, redis);
                var service = new RoomService(null!, user, repository, null!, null!, null!,
                    NullLogger<RoomService>.Instance, null!, user);
                var membership = new UserSessionService(new UserSessionRepository(provider, user), null!, user);
                var hub = new StreamWatchHub(membership, service, user, repository, new RoomConnections()) { Context = new Caller(session) };
                await Assert.ThrowsAsync<HubException>(() => hub.SetPlaylistVote(new(id, 0, "d")));
                await sessions.Create(session, token);
                created.Add(session);
                voters.Add(hub);
            }

            await Task.WhenAll(voters.Select((hub, i) => hub.SetPlaylistVote(new(id, 0, i < 4 ? "d" : "a"))));
            var snapshot = await new RoomRepository(provider, leader, redis).GetByIdAsync(id, token);
            Assert.Equal(6, snapshot!.Votes.Count);
            Assert.Equal("d", snapshot.NextVideo()?.Id);

            async Task<bool> Advance()
            {
                var repository = new RoomRepository(provider, leader, redis);
                var service = new RoomService(null!, leader, repository, null!, null!, null!,
                    NullLogger<RoomService>.Instance, null!, leader);
                await using var lease = await repository.LockAsync(id, token);
                var result = await service.ChangeVideoFromPlaylistItemAsync(new()
                {
                    RoomId = id, VideoRevision = 0, PlaylistItemId = null
                });
                return result.IsSuccess;
            }

            var transitions = await Task.WhenAll(Advance(), Advance());
            Assert.Single(transitions, success => success);
            var updated = await new RoomRepository(provider, leader, redis).GetByIdAsync(id, token);
            Assert.Equal("d", updated!.PlaylistItemId);
            Assert.Empty(updated.Votes);
            Assert.Equal(1, updated.VideoRevision);
        }
        finally
        {
            foreach (var session in created) await sessions.Remove(session, CancellationToken.None);
            await rooms.DeleteAsync(room, CancellationToken.None);
        }
    }

    [Fact]
    public void RoomConnectionAbortTargetsOnlyTheExpelledConnection()
    {
        var connections = new RoomConnections();
        var expelled = new Caller(new UserSessionCache { ConnectionId = "expelled", UserId = "target", RoomId = "room" });
        var remaining = new Caller(new UserSessionCache { ConnectionId = "remaining", UserId = "leader", RoomId = "room" });
        connections.Track(expelled);
        connections.Track(remaining);

        connections.Abort(expelled.ConnectionId);

        Assert.True(expelled.WasAborted);
        Assert.False(remaining.WasAborted);
    }

    [Fact]
    public async Task RoomBlockPreventsReconnectAndOnlyLeaderCanRemoveIt()
    {
        var redisEndpoint = Environment.GetEnvironmentVariable("STREAMWATCH_TEST_REDIS");
        Assert.SkipWhen(string.IsNullOrEmpty(redisEndpoint),
            "Set STREAMWATCH_TEST_REDIS to a Redis Stack instance with room and session indexes.");

        using var redis = await ConnectionMultiplexer.ConnectAsync(redisEndpoint);
        var provider = new RedisConnectionProvider(redis);
        var leader = new Services(room, room.LeaderAccountId);
        var rooms = new RoomRepository(provider, leader, redis);
        var sessions = new UserSessionRepository(provider, leader);
        var token = TestContext.Current.CancellationToken;
        room.Title = "Room blocks test";
        room.VideoUrl = "b";
        room.VideoProvider = "YouTube";
        room.CreatedByAccountId = leader.Id;
        var roomId = await rooms.SaveAsync(room, token);
        var blockedAccountId = Guid.NewGuid().ToString();
        var otherRoomId = Ulid.NewUlid().ToString();
        var anotherBlockedId = Guid.NewGuid().ToString();
        var leaderSession = CreateSession(leader.Id);
        var memberSession = CreateSession(Guid.NewGuid().ToString());
        var targetSession = CreateSession(blockedAccountId);
        var connections = new RoomConnections();
        var target = new Caller(targetSession);
        connections.Track(target);
        var deliveries = new RoomDeliveries();

        try
        {
            await rooms.BlockUserAsync(otherRoomId, new BlockedRoomUser(blockedAccountId, "Blocked elsewhere"));
            await sessions.Create(leaderSession, token);
            await sessions.Create(memberSession, token);
            await sessions.Create(targetSession, token);

            var leaderHub = CreateHub(leaderSession);
            await Assert.ThrowsAsync<HubException>(() => leaderHub.KickRoomUser(roomId, leader.Id));
            await leaderHub.KickRoomUser(roomId, blockedAccountId);
            Assert.True(target.WasAborted);
            Assert.Equal((targetSession.ConnectionId, roomId), deliveries.RemovedFromGroup);
            Assert.Contains("RoomBlocked", deliveries.Events);
            Assert.Contains("UserLeftRoom", deliveries.Events);

            var blocked = CreateHub(CreateSession(blockedAccountId));
            var error = await Assert.ThrowsAsync<HubException>(() => blocked.ConnectToRoom(roomId, "old-connection"));
            Assert.Equal("ROOM_BLOCKED", error.Message);
            Assert.Null(await sessions.FindUserSessionInRoomAsync(roomId, blockedAccountId));

            var member = CreateHub(memberSession);
            await Assert.ThrowsAsync<HubException>(() => member.GetBlockedRoomUsers(roomId));
            await Assert.ThrowsAsync<HubException>(() => member.UnblockRoomUser(roomId, blockedAccountId));
            await Assert.ThrowsAsync<HubException>(() => member.KickRoomUser(roomId, leader.Id));

            Assert.Equal(targetSession.UserName, Assert.Single(await leaderHub.GetBlockedRoomUsers(roomId)).UserName);

            await rooms.BlockUserAsync(roomId, new BlockedRoomUser(anotherBlockedId, "Another user"));
            using var newConnection = await ConnectionMultiplexer.ConnectAsync(redisEndpoint);
            var reconnectedRooms = new RoomRepository(new RedisConnectionProvider(newConnection), leader, newConnection);
            Assert.True(await reconnectedRooms.IsUserBlockedAsync(roomId, blockedAccountId));

            await leaderHub.UnblockRoomUser(roomId, blockedAccountId);
            Assert.Equal(anotherBlockedId, Assert.Single(await leaderHub.GetBlockedRoomUsers(roomId)).AccountId);
            Assert.False(await reconnectedRooms.IsUserBlockedAsync(roomId, blockedAccountId));
            Assert.True(await reconnectedRooms.IsUserBlockedAsync(otherRoomId, blockedAccountId));
        }
        finally
        {
            await sessions.Remove(leaderSession, CancellationToken.None);
            await sessions.Remove(memberSession, CancellationToken.None);
            await sessions.Remove(targetSession, CancellationToken.None);
            await rooms.DeleteAsync(room, CancellationToken.None);
            await rooms.UnblockUserAsync(roomId, blockedAccountId);
            await rooms.UnblockUserAsync(roomId, anotherBlockedId);
            await rooms.UnblockUserAsync(otherRoomId, blockedAccountId);
        }

        UserSessionCache CreateSession(string accountId) => new()
        {
            RoomId = roomId, UserId = accountId, UserName = accountId,
            ConnectionId = Guid.NewGuid().ToString(), EnteredAt = DateTime.UtcNow
        };

        StreamWatchHub CreateHub(UserSessionCache session)
        {
            var user = new Services(room, session.UserId);
            var repository = new RoomRepository(provider, user, redis);
            var service = new RoomService(null!, user, repository, null!, null!, null!,
                NullLogger<RoomService>.Instance, null!, user);
            var membership = new UserSessionService(new UserSessionRepository(provider, user), null!, user);
            return new StreamWatchHub(membership, service, user, repository, connections)
            {
                Context = new Caller(session),
                Clients = deliveries,
                Groups = deliveries
            };
        }
    }

    private sealed class Caller(UserSessionCache session) : HubCallerContext
    {
        public override string ConnectionId => session.ConnectionId;
        public override string UserIdentifier => session.UserId;
        public override System.Security.Claims.ClaimsPrincipal? User => null;
        public override IDictionary<object, object?> Items { get; } = new Dictionary<object, object?>();
        public override IFeatureCollection Features { get; } = new FeatureCollection();
        public override CancellationToken ConnectionAborted => CancellationToken.None;
        public bool WasAborted { get; private set; }
        public override void Abort() => WasAborted = true;
    }

    private sealed class RoomDeliveries : IHubCallerClients, IGroupManager, ISingleClientProxy
    {
        public (string ConnectionId, string Group)? RemovedFromGroup { get; private set; }
        public List<string> Events { get; } = [];

        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken)
        {
            RemovedFromGroup = (connectionId, groupName);
            return Task.CompletedTask;
        }

        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken)
        {
            Events.Add(method);
            return Task.CompletedTask;
        }

        public ISingleClientProxy Client(string connectionId) => this;
        IClientProxy IHubClients<IClientProxy>.Client(string connectionId) => this;
        public ISingleClientProxy Caller => this;
        IClientProxy IHubCallerClients<IClientProxy>.Caller => this;
        public IClientProxy Group(string groupName) => this;
        public IClientProxy All => throw new NotSupportedException();
        public IClientProxy Others => throw new NotSupportedException();
        public IClientProxy AllExcept(IReadOnlyList<string> excludedConnectionIds) => throw new NotSupportedException();
        public IClientProxy Clients(IReadOnlyList<string> connectionIds) => throw new NotSupportedException();
        public IClientProxy Groups(IReadOnlyList<string> groupNames) => throw new NotSupportedException();
        public IClientProxy GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => throw new NotSupportedException();
        public IClientProxy OthersInGroup(string groupName) => throw new NotSupportedException();
        public IClientProxy User(string userId) => throw new NotSupportedException();
        public IClientProxy Users(IReadOnlyList<string> userIds) => throw new NotSupportedException();
        public Task<T> InvokeCoreAsync<T>(string method, object?[] args, CancellationToken cancellationToken) => throw new NotSupportedException();
        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken) => throw new NotSupportedException();
    }

    private sealed class Services(RoomCache room, string userId) :
        ICurrentUserService, IRoomRepository, IRealtimeMessengerService, IAsyncDisposable, IEventBus, ICategoryService
    {
        public Task<string?> ResolveIdAsync(string id, bool allowAll = false) => Task.FromResult<string?>(id);
        public Task<List<CategoryModel>> ListAsync() => throw new NotSupportedException();
        public Task<Result<List<CategoryModel>>> SaveAsync(string? id, CategoryRequest request) => throw new NotSupportedException();
        public Task<Result<List<CategoryModel>>> DeleteAsync(string id) => throw new NotSupportedException();
        public Task<IEnumerable<RoomCache>> GetByCategoryAsync(string id) => throw new NotSupportedException();
        public string Id => userId;
        public string? Name => userId;
        public string? Role => null;
        public string? IpAddress => null;
        public string? ProfilePicUrl => null;
        public (string?, string?) Country => default;
        public Task<IAsyncDisposable> LockAsync(string id, CancellationToken ct) => Task.FromResult<IAsyncDisposable>(this);
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        public Task<RoomCache?> GetByIdAsync(string id, CancellationToken ct) => Task.FromResult<RoomCache?>(Created ?? room);
        public Task<IReadOnlyList<BlockedRoomUser>> GetBlockedUsersAsync(string roomId) => throw new NotSupportedException();
        public Task<bool> IsUserBlockedAsync(string roomId, string accountId) => Task.FromResult(false);
        public Task BlockUserAsync(string roomId, BlockedRoomUser user) => throw new NotSupportedException();
        public Task UnblockUserAsync(string roomId, string accountId) => throw new NotSupportedException();
        public Task UpdateAsync(RoomCache value, CancellationToken ct) => Task.CompletedTask;
        public Task SendToGroupAsync(string group, string method, object obj) => Task.CompletedTask;
        public RoomCache? Created { get; private set; }
        public Task<string> SaveAsync(RoomCache value, CancellationToken ct)
        {
            Created = value;
            value.Id = room.Id;
            return Task.FromResult(value.Id.ToString());
        }
        public Task PublishAsync<TEvent>(TEvent message, CancellationToken ct) where TEvent : IEvent => Task.CompletedTask;
        public Task DeleteAsync(RoomCache value, CancellationToken ct) => throw new NotSupportedException();
        public Task DeleteAsync(IEnumerable<RoomCache> rooms, CancellationToken ct) => throw new NotSupportedException();
        public Task<IEnumerable<RoomCache>> GetAllAsync(CancellationToken ct) => throw new NotSupportedException();
        public Task<IEnumerable<RoomCache>> GetEmptyRooms() => throw new NotSupportedException();
        public Task<IEnumerable<RoomCache>> GetLedRoomsAsync(string id) => throw new NotSupportedException();
        public Task<IEnumerable<RoomCache>> GetPagedAsync(int page, int size, string category, bool nsfw, RoomOrderBy order, CancellationToken ct) => throw new NotSupportedException();
        public Task<int> CountAsync(CancellationToken ct) => throw new NotSupportedException();
        public Task SendToUserAsync(string id, string method, params object[] args) => throw new NotSupportedException();
        public Task SendToUsersAsync(string a, string b, string method, object obj) => throw new NotSupportedException();
        public Task SendToUserAsync(string id, string method, object obj) => throw new NotSupportedException();
        public Task BroadcastAsync(string method, params object[] args) => throw new NotSupportedException();
        public Task SendToClientAsync(string id, string method, object obj) => throw new NotSupportedException();
    }
}

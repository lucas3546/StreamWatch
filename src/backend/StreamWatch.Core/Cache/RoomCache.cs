using System.Text.Json.Serialization;
using Redis.OM.Modeling;
using StreamWatch.Core.Enums;

namespace StreamWatch.Core.Cache;


[Document(StorageType = StorageType.Json, Prefixes = new[] { "RoomCache" })]
public class RoomCache
{
    [RedisIdField]
    [Indexed]
    public Ulid Id { get; set; }
    public string? PlaylistItemId { get; set; }
    public bool CommunityVoting { get; set; }
    public long VotingRound { get; set; }
    public List<PlaylistVote> Votes { get; set; } = [];

    public void ResetVotes()
    {
        VotingRound++;
        Votes.Clear();
    }

    public bool SetVote(string userId, long round, string? itemId)
    {
        if (!CommunityVoting || round != VotingRound || userId == LeaderAccountId) return false;
        if (itemId != null && !PlaylistVideoItems.Any(item => item.Id == itemId && !IsCurrent(item)))
            return false;

        Votes.RemoveAll(vote => vote.UserId == userId);
        if (itemId != null) Votes.Add(new PlaylistVote(userId, itemId));
        return true;
    }

    private bool IsCurrent(PlaylistVideoItem item) =>
        PlaylistItemId == null ? item.VideoUrl == VideoUrl : item.Id == PlaylistItemId;

    public PlaylistVideoItem? NextVideo()
    {
        var index = PlaylistVideoItems.FindIndex(IsCurrent);
        if (index < 0) return null;
        var following = PlaylistVideoItems.Skip(index + 1);
        if (!CommunityVoting || Votes.Count == 0) return following.FirstOrDefault();

        // MaxBy keeps the first tie in playback order, wrapping only for voted items.
        var counts = Votes.CountBy(vote => vote.PlaylistItemId).ToDictionary();
        return following.Concat(PlaylistVideoItems.Take(index))
            .Where(item => counts.ContainsKey(item.Id))
            .MaxBy(item => counts[item.Id]) ?? following.FirstOrDefault();
    }

    public long PlaybackVersion { get; set; }
    public long VideoRevision { get; set; }
    [Indexed]
    public string Title { get; set; }
    // Existing Redis documents default to custom titles.
    public bool IsTitleAutomatic { get; set; }
    [Indexed]
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public RoomCategory Category { get; set; }
    [Indexed]
    public string VideoUrl { get; set; }
    [Indexed]
    public string ThumbnailUrl { get; set; }
    [Indexed]
    public bool IsPublic { get; set; }
    [Indexed]
    public string VideoProvider { get; set; }
    [Indexed]
    public string LeaderAccountId { get; set; }
    [Indexed]
    public string CreatedByAccountId { get; set; }
    [Indexed]
    public bool IsPaused { get; set; }
    [Indexed]
    public bool IsPermanent { get; set; }
    [Indexed]
    public decimal LastLeaderUpdateTime { get; set; }
    [Indexed]
    public decimal CurrentVideoTime { get; set; }
    [Indexed]
    public DateTime CreatedAt { get; set; }
    [Indexed]
    public DateTimeOffset? EmptySince { get; set; }
    [Indexed]
    public int UsersCount { get; set; }
    [Indexed(CascadeDepth = 1)]
    public List<PlaylistVideoItem> PlaylistVideoItems { get; set; } = new List<PlaylistVideoItem>();
    public Guid? MediaId { get; set; }
    public SubtitleTrack? Subtitle { get; set; }
}

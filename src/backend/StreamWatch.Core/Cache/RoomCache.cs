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

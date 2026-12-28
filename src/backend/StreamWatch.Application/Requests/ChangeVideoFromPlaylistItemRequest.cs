using System;

namespace StreamWatch.Application.Requests;

public record ChangeVideoFromPlaylistItemRequest
{
    public required string RoomId { get; set; }
    public required long VideoRevision { get; init; }
    // Null requests automatic advancement after playback ends.
    public required string? PlaylistItemId { get; init; }


    public void ValidateModel()
    {
        if (!Ulid.TryParse(RoomId, out _)) throw new ArgumentException("RoomId is not a valid room id");
        
        if (PlaylistItemId != null && !Guid.TryParse(PlaylistItemId, out _)) throw new ArgumentException("PlaylistItemId is not a valid id");
    }
}

public record SetPlaylistVoteRequest(string RoomId, long VotingRound, string? PlaylistItemId);

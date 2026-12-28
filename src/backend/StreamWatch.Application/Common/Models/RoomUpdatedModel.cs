using System.Text.Json.Serialization;
using StreamWatch.Core.Enums;

namespace StreamWatch.Application.Common.Models;

public record class RoomUpdatedModel(
    string Title,
    string Category,
    bool IsPublic,
    bool IsTitleAutomatic,
    bool CommunityVoting,
    long VotingRound
);

public record RoomVotingSettings(string Id, string Title, bool CommunityVoting);
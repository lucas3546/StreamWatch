using System.ComponentModel.DataAnnotations;
using StreamWatch.Core.Enums;

namespace StreamWatch.Application.Requests;

public record CreateRoomRequest
{
    public bool CommunityVoting { get; init; }
    private readonly string? _title;

    [Length(4, 40)]
    public string? Title
    {
        get => _title;
        init => _title = string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    [Required, MaxLength(32)]
    public string Category { get; init; } = "";
    public RoomVideoProvider Provider { get; init; }
    [Length(1, 300)]
    public string? VideoUrl { get; init; }
    public Guid? MediaId { get; init; }
    public bool IsPublic  { get; init; }
}
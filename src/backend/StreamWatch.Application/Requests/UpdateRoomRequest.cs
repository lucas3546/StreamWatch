using System;
using System.ComponentModel.DataAnnotations;
using StreamWatch.Core.Enums;

namespace StreamWatch.Application.Requests;

public record UpdateRoomRequest{
    [Length(1, 40)]
    public required string Id {get; init;}
    public bool? CommunityVoting { get; init; }
    private readonly string? _title;

    [Length(4, 40)]
    public string? Title
    {
        get => _title;
        init => _title = string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    [Required, MaxLength(32)]
    public required string Category { get; init; }
    public required bool IsPublic {get; init;}
};

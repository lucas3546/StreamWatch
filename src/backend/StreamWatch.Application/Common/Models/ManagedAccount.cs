namespace StreamWatch.Application.Common.Models;

public record ManagedAccount
{
    public required string Id { get; init; }
    public string? UserName { get; init; }
    public string? Email { get; init; }
    public required string Role { get; init; }
}

using System.ComponentModel.DataAnnotations;

namespace StreamWatch.Application.Requests;

public record CategoryRequest
{
    private readonly string _name = "";

    [Required, MaxLength(40)]
    public required string Name
    {
        get => _name;
        init => _name = value?.Trim() ?? "";
    }
}

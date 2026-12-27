using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;
using StreamWatch.Application.Common.Attributes;

namespace StreamWatch.Application.Requests;

public record UploadSubtitleRequest
{
    [Required, AllowedExtensions("srt", "vtt", "ass", "ssa")]
    public required IFormFile File { get; init; }

    [StringLength(35), RegularExpression(@"[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*")]
    public string? Language { get; init; }

    [StringLength(80), RegularExpression(@"[^\p{C}]+")]
    public string? Label { get; init; }
}

public record UploadSubtitleFileRequest(Guid MediaId, string FileName, Stream Content,
    long Size, string? Language, string? Label);

using StreamWatch.Application.Common.Models;

namespace StreamWatch.Application.Responses;

public record LatestMediaItem(
    ExtendedMediaModel Media,
    string FileName,
    string ContentType,
    DateTimeOffset CreatedAt,
    string UploaderId,
    string? UploaderName);

public record GetLatestMediaResponse(IReadOnlyList<LatestMediaItem> Items, bool HasMore);

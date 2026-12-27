using StreamWatch.Application.Common.Models;

namespace StreamWatch.Application.Responses;

public record GetStorageOverviewResponse(
    decimal storageUse,
    long limitUsagePerUser,
    IEnumerable<ExtendedMediaModel> medias);

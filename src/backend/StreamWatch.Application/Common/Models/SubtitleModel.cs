namespace StreamWatch.Application.Common.Models;

public record SubtitleModel(Guid SubtitleId, string FileName, string Url, string Format,
    string? Language, string? Label, decimal Size);

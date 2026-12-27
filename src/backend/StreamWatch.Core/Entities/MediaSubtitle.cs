using StreamWatch.Core.Common;
using StreamWatch.Core.Enums;

namespace StreamWatch.Core.Entities;

public class MediaSubtitle : BaseAuditableEntity<Guid>
{
    public Guid MediaId { get; set; }
    public required string FileName { get; set; }
    public required string OriginalFileName { get; set; }
    public required string ContentType { get; set; }
    public decimal Size { get; set; }
    public SubtitleFormat Format { get; set; }
    public string? Language { get; set; }
    public string? Label { get; set; }
}

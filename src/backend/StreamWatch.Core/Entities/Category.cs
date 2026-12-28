using StreamWatch.Core.Common;

namespace StreamWatch.Core.Entities;

public class Category : BaseAuditableEntity<string>
{
    // These keys retain their filtering semantics even when the label changes.
    public const string All = "All";
    public const string Restricted = "Nsfw";

    public required string Name { get; set; }
    public required string NormalizedName { get; set; }
}

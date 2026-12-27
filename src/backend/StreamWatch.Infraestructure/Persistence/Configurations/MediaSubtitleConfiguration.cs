using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StreamWatch.Core.Entities;

namespace StreamWatch.Infraestructure.Persistence.Configurations;

public class MediaSubtitleConfiguration : IEntityTypeConfiguration<MediaSubtitle>
{
    public void Configure(EntityTypeBuilder<MediaSubtitle> builder)
    {
        builder.HasOne<Media>().WithOne(media => media.Subtitle)
            .HasForeignKey<MediaSubtitle>(subtitle => subtitle.MediaId)
            .OnDelete(DeleteBehavior.Cascade);

        // Every replacement gets a new key, so concurrent edits cannot delete the winner.
        builder.Property(x => x.FileName).IsConcurrencyToken().HasMaxLength(128);
        builder.Property(x => x.OriginalFileName).HasMaxLength(255);
        builder.Property(x => x.Language).HasMaxLength(35);
        builder.Property(x => x.Label).HasMaxLength(80);
    }
}

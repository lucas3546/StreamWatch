using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StreamWatch.Core.Entities;

namespace StreamWatch.Infraestructure.Persistence.Configurations;

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.Property(category => category.Id).HasMaxLength(32);
        builder.Property(category => category.Name).HasMaxLength(40);
        builder.Property(category => category.NormalizedName).HasMaxLength(40);
        builder.HasIndex(category => category.NormalizedName).IsUnique();
    }
}

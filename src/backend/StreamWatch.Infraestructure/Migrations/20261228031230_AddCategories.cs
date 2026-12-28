using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StreamWatch.Infraestructure.Migrations;

/// <inheritdoc />
public partial class _20261228031230_AddCategories : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Categories",
            columns: table => new
            {
                Id = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                Name = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                NormalizedName = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                CreatedBy = table.Column<string>(type: "text", nullable: true),
                LastModifiedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                LastModifiedBy = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Categories", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Categories_NormalizedName",
            table: "Categories",
            column: "NormalizedName",
            unique: true);

        // Redis already stores the old enum names. Keep them as immutable IDs.
        string[] names = ["Movies", "Series", "Music", "Anime", "Videos", "Sports", "Nsfw"];
        var createdAt = DateTimeOffset.UnixEpoch;
        foreach (var name in names)
        {
            migrationBuilder.InsertData("Categories", ["Id", "Name", "NormalizedName", "CreatedAt"],
                new object[] { name, name, name.ToUpperInvariant(), createdAt });
            createdAt = createdAt.AddSeconds(1);
        }
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "Categories");
    }
}

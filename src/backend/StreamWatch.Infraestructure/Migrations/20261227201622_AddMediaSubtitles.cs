using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StreamWatch.Infraestructure.Migrations;

/// <inheritdoc />
public partial class _20261227201622_AddMediaSubtitles : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "MediaSubtitles",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                MediaId = table.Column<Guid>(type: "uuid", nullable: false),
                FileName = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                OriginalFileName = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                ContentType = table.Column<string>(type: "text", nullable: false),
                Size = table.Column<decimal>(type: "numeric", nullable: false),
                Format = table.Column<int>(type: "integer", nullable: false),
                Language = table.Column<string>(type: "character varying(35)", maxLength: 35, nullable: true),
                Label = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                CreatedBy = table.Column<string>(type: "text", nullable: true),
                LastModifiedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                LastModifiedBy = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_MediaSubtitles", x => x.Id);
                table.ForeignKey(
                    name: "FK_MediaSubtitles_Media_MediaId",
                    column: x => x.MediaId,
                    principalTable: "Media",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_MediaSubtitles_MediaId",
            table: "MediaSubtitles",
            column: "MediaId",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "MediaSubtitles");
    }
}

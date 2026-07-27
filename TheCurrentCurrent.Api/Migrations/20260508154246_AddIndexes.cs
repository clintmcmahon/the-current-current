using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TheCurrentCurrent.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Songs_Title_Artist",
                table: "Songs",
                columns: new[] { "Title", "Artist" })
                .Annotation("MySql:FullTextIndex", true);

            migrationBuilder.CreateIndex(
                name: "IX_Plays_PlayedAt_SongId",
                table: "Plays",
                columns: new[] { "PlayedAt", "SongId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Songs_Title_Artist",
                table: "Songs");

            migrationBuilder.DropIndex(
                name: "IX_Plays_PlayedAt_SongId",
                table: "Plays");
        }
    }
}

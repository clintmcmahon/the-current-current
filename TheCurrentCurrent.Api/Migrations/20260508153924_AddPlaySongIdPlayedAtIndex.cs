using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TheCurrentCurrent.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddPlaySongIdPlayedAtIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_Plays_SongId_PlayedAt",
                table: "Plays",
                columns: new[] { "SongId", "PlayedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Plays_SongId_PlayedAt",
                table: "Plays");
        }
    }
}

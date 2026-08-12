namespace TheCurrentCurrent.Api.Controllers;

public record AnnualRankRow(int Year, int Plays, int Rank);
public record YearCountRow(int Year, int Count);
public record SongPlayCountRow(int SongId, int PlayCount);

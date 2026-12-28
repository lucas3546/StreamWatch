using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using StreamWatch.Application.Requests;
using StreamWatch.Core.Cache;
using StreamWatch.Core.Enums;
using Xunit;

public class RoomTitleTests
{
    [Theory]
    [InlineData(null, null, true)]
    [InlineData("", null, true)]
    [InlineData("   ", null, true)]
    [InlineData("  Movie night  ", "Movie night", true)]
    [InlineData("  abc  ", "abc", false)]
    [InlineData("12345678901234567890123456789012345678901", "12345678901234567890123456789012345678901", false)]
    public void CreateAndUpdateValidateOnlyNonblankTrimmedTitles(string? title, string? expected, bool valid)
    {
        var create = new CreateRoomRequest { Title = title, Category = "Movies" };
        var update = new UpdateRoomRequest
        {
            Id = "room",
            Title = title,
            Category = "Movies",
            IsPublic = true
        };

        Assert.Equal(expected, create.Title);
        Assert.Equal(expected, update.Title);
        Assert.Equal(valid, Validator.TryValidateObject(create, new ValidationContext(create), null, true));
        Assert.Equal(valid, Validator.TryValidateObject(update, new ValidationContext(update), null, true));
    }

    [Fact]
    public void ExistingRoomDocumentKeepsItsCustomTitle()
    {
        var room = JsonSerializer.Deserialize<RoomCache>("""{"Title":"Movie night"}""")!;

        Assert.Equal("Movie night", room.Title);
        Assert.False(room.IsTitleAutomatic);
    }
}

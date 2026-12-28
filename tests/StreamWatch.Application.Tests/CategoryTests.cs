using System.Reflection;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Redis.OM;
using StackExchange.Redis;
using StreamWatch.Api;
using StreamWatch.Api.Controllers.v1;
using StreamWatch.Api.Infraestructure.Services;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Services;
using StreamWatch.Core.Cache;
using StreamWatch.Infraestructure.Persistence;
using StreamWatch.Infraestructure.Repositories;
using Xunit;

public class CategoryTests
{
    [Fact]
    public async Task PublicReadAndModeratedWrites()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddApiServices(builder.Configuration);
        await using var app = builder.Build();
        var type = typeof(CategoriesController);
        var policy = type.GetCustomAttribute<AuthorizeAttribute>()!.Policy!;
        Assert.NotNull(type.GetMethod("List")!.GetCustomAttribute<AllowAnonymousAttribute>());
        foreach (var action in new[] { "Create", "Update", "Delete" })
            Assert.Null(type.GetMethod(action)!.GetCustomAttribute<AllowAnonymousAttribute>());

        var auth = app.Services.GetRequiredService<IAuthorizationService>();
        foreach (var role in new[] { "Admin", "Mod", "User" })
        {
            var identity = new ClaimsIdentity([new Claim(ClaimTypes.Role, role)], "test");
            var result = await auth.AuthorizeAsync(new ClaimsPrincipal(identity), null, policy);
            Assert.Equal(role != "User", result.Succeeded);
        }
    }

    [Fact]
    public async Task CategoryLifecycle()
    {
        var postgres = Environment.GetEnvironmentVariable("STREAMWATCH_TEST_POSTGRES");
        var endpoint = Environment.GetEnvironmentVariable("STREAMWATCH_TEST_REDIS");
        Assert.SkipWhen(string.IsNullOrEmpty(postgres) || string.IsNullOrEmpty(endpoint),
            "Set STREAMWATCH_TEST_POSTGRES and STREAMWATCH_TEST_REDIS for category persistence tests.");
        var token = TestContext.Current.CancellationToken;
        var schema = $"category_test_{Guid.NewGuid():N}";
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql($"{postgres};Search Path={schema}").Options;
        await using var db = new ApplicationDbContext(options);
        using var redis = await ConnectionMultiplexer.ConnectAsync(endpoint);
        var rooms = new RoomRepository(new RedisConnectionProvider(redis), null!, redis);
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddSignalR();
        builder.Services.AddSingleton<RealtimeMessengerService>();
        await using var app = builder.Build();
        var messenger = app.Services.GetRequiredService<RealtimeMessengerService>();
        var sessions = new UserSessionRepository(new RedisConnectionProvider(redis), null!);
        var service = new CategoryService(db, rooms, new RoomClosureService(rooms, sessions, messenger), messenger,
            NullLogger<CategoryService>.Instance);
        var create = "CREATE SCHEMA " + schema;
        var drop = "DROP SCHEMA " + schema + " CASCADE";
        await db.Database.ExecuteSqlRawAsync(create, token);
        try
        {
            await db.Database.MigrateAsync(token);
            Assert.Equal(new[] { "Movies", "Series", "Music", "Anime", "Videos", "Sports", "Nsfw" },
                (await service.ListAsync()).Select(c => c.Id));
            Assert.Equal("Movies", await service.ResolveIdAsync("movies"));
            Assert.Null(await service.ResolveIdAsync("All"));
            Assert.Equal("All", await service.ResolveIdAsync("all", allowAll: true));
            foreach (var invalid in new[] { " ", " All ", "movies", new string('a', 41), "a\nb" })
                Assert.False((await service.SaveAsync(null, new CategoryRequest { Name = invalid })).IsSuccess);

            var added = await service.SaveAsync(null, new CategoryRequest { Name = "  Live shows " });
            var item = Assert.Single(added.Data!, c => c.Name == "Live shows");
            var affected = Enumerable.Range(0, 2).Select(_ => new RoomCache
            {
                Id = Ulid.NewUlid(), Title = "Category test", Category = item.Id, UsersCount = 1
            }).ToArray();
            try
            {
                foreach (var room in affected)
                {
                    var roomId = await rooms.SaveAsync(room, token);
                    await sessions.Create(new UserSessionCache
                    {
                        RoomId = roomId, UserId = "test-user", ConnectionId = Guid.NewGuid().ToString("N")
                    }, token);
                }
                Assert.True((await service.SaveAsync(item.Id, new CategoryRequest { Name = "Live music" })).IsSuccess);
                Assert.True((await service.DeleteAsync(item.Id)).IsSuccess);
                foreach (var room in affected)
                {
                    var roomId = room.Id.ToString();
                    Assert.Null(await rooms.GetByIdAsync(roomId, token));
                    Assert.Empty(await sessions.GetUsersFromRoomAsync(roomId));
                }
            }
            finally
            {
                foreach (var room in affected)
                {
                    foreach (var session in await sessions.GetUsersFromRoomAsync(room.Id.ToString()))
                        await sessions.Remove(session, CancellationToken.None);
                    await rooms.DeleteAsync(room, CancellationToken.None);
                }
            }
            Assert.Null(await service.ResolveIdAsync(item.Id));
            Assert.False((await service.DeleteAsync(item.Id)).IsSuccess);
        }
        finally
        {
            await db.Database.ExecuteSqlRawAsync(drop, CancellationToken.None);
        }
    }
}

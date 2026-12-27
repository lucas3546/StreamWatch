using System.Linq.Expressions;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using StreamWatch.Api;
using StreamWatch.Api.Controllers.v1;
using Swashbuckle.AspNetCore.Swagger;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using StreamWatch.Application.Common.Helpers;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Services;
using StreamWatch.Core.Entities;
using StreamWatch.Core.Enums;
using StreamWatch.Core.Errors;
using StreamWatch.Core.Options;
using StreamWatch.Infraestructure.Persistence;
using StreamWatch.Infraestructure.Services;
using Xunit;

public class SubtitleTests
{
    private const string Srt = "\uFEFF1\r\n00:00:01,125 --> 00:00:03,456\r\n<i>Olá</i>\r\nHi\r\n\r\n2\r\n00:00:04,001 --> 00:00:05,999\r\nEnd";
    private const string Vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello";
    private const string Ass = "[Script Info]\n[Events]\nFormat: Start, End, Text\nDialogue: 0:00:01.00,0:00:02.00,Hello";

    [Theory]
    [InlineData(65001, false)]
    [InlineData(65001, true)]
    [InlineData(1200, false)]
    [InlineData(1200, true)]
    [InlineData(1201, false)]
    [InlineData(1201, true)]
    [InlineData(1252, false)]
    [InlineData(28591, false)]
    public void NormalizesSubtitleWithoutChangingTiming(int codePage, bool includeBom)
    {
        var source = codePage == 1252 ? Srt.TrimStart('\uFEFF').Replace("Hi", "“Hi” €") : Srt.TrimStart('\uFEFF');
        var encoding = codePage == 1252
            ? CodePagesEncodingProvider.Instance.GetEncoding(codePage)!
            : Encoding.GetEncoding(codePage);
        byte[] bytes = includeBom ? [.. encoding.GetPreamble(), .. encoding.GetBytes(source)] : encoding.GetBytes(source);

        Assert.Null(SubtitleValidationHelper.Validate(bytes, SubtitleFormat.Srt, out var normalized));
        Assert.Equal(source, Encoding.UTF8.GetString(normalized).TrimStart('\uFEFF'));
    }

    [Theory]
    [InlineData(Srt, SubtitleFormat.Srt)]
    [InlineData(Vtt, SubtitleFormat.Vtt)]
    [InlineData(Ass, SubtitleFormat.Ass)]
    [InlineData(Ass, SubtitleFormat.Ssa)]
    public void AcceptsTimedText(string content, SubtitleFormat format) =>
        Assert.Null(SubtitleValidationHelper.Validate(Encoding.UTF8.GetBytes(content), format));

    [Theory]
    [InlineData(Vtt)]
    [InlineData("1\n00:00:03,100 --> 00:00:03,099\nHi")]
    [InlineData("1\n00:00:00,100 --> 00:00:01,099\n")]
    [InlineData("1\n00:00:00,100 --> 00:00:01,099\nHi\n2\n00:00:02,000 --> 00:00:03,000\nEnd")]
    public void RejectsInvalidSrt(string content) =>
        Assert.NotNull(SubtitleValidationHelper.Validate(Encoding.UTF8.GetBytes(content), SubtitleFormat.Srt));

    [Theory]
    [InlineData("WEBVTT")]
    [InlineData("WEBVTT\n\n00:02.000 --> 00:01.000\nHi")]
    [InlineData("WEBVTT\n\n00:02.000 --> 00:03.000\n\0")]
    [InlineData(Ass)]
    public void RejectsInvalidVtt(string content) =>
        Assert.NotNull(SubtitleValidationHelper.Validate(Encoding.UTF8.GetBytes(content), SubtitleFormat.Vtt));

    [Fact]
    public void RejectsBinaryAndAttachments()
    {
        Assert.NotNull(SubtitleValidationHelper.Validate([255], SubtitleFormat.Ssa));
        Assert.NotNull(SubtitleValidationHelper.Validate(Encoding.UTF8.GetBytes(Ass + "\n[Fonts]"), SubtitleFormat.Ass));
    }

    [Fact]
    public async Task SwaggerDescribesMultipartAndRemoval()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddApiServices(builder.Configuration);
        builder.Services.AddControllers().AddApplicationPart(typeof(AccountStorageController).Assembly);
        await using var app = builder.Build();
        var document = app.Services.GetRequiredService<ISwaggerProvider>().GetSwagger("v1");
        var paths = document.Paths!.ToDictionary(p => p.Key, p => p.Value, StringComparer.OrdinalIgnoreCase);
        var upload = paths["/v1/AccountStorage/upload-subtitle/{mediaId}"].Operations![HttpMethod.Post];
        Assert.True(upload.RequestBody!.Content!.ContainsKey("multipart/form-data"));
        var removal = paths["/v1/AccountStorage/remove-subtitle/{mediaId}"];
        Assert.True(removal.Operations!.ContainsKey(HttpMethod.Delete));
    }

    [Fact]
    public void LimitsOutlineExpansionInBothScriptFormats()
    {
        const string style = "[V4+ Styles]\nFormat: Name, Fontname, Outline\nStyle: Default,Arial,999999999\n";
        foreach (var format in new[] { SubtitleFormat.Ass, SubtitleFormat.Ssa })
            Assert.NotNull(SubtitleValidationHelper.Validate(Encoding.UTF8.GetBytes(style + Ass), format));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task StorageLifecycle(bool useDeploymentScript)
    {
        var connection = Environment.GetEnvironmentVariable("STREAMWATCH_TEST_POSTGRES");
        Assert.SkipWhen(string.IsNullOrEmpty(connection), "Set STREAMWATCH_TEST_POSTGRES to a disposable PostgreSQL database.");
        var token = TestContext.Current.CancellationToken;
        var schema = $"subtitle_test_{Guid.NewGuid():N}";
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql($"{connection};Search Path={schema}").Options;
        await using var db = new ApplicationDbContext(options);
        // Only generated GUIDs are used as SQL identifiers.
        var createSchema = "CREATE SCHEMA " + schema;
        var dropSchema = "DROP SCHEMA " + schema + " CASCADE";
        await db.Database.ExecuteSqlRawAsync(createSchema, token);
        try
        {
            if (useDeploymentScript)
            {
                var script = await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "migration.sql"), token);
                await db.Database.ExecuteSqlRawAsync(script, token);
                await db.Database.ExecuteSqlRawAsync(script, token);
            }
            else
            {
                await db.Database.MigrateAsync(token);
            }
            var storage = new Storage();
            var quota = new S3StorageOptions { LimitUsagePerUser = 1024 };
            var service = new AccountStorageService(storage, db, storage, storage, null!, null!,
                NullLogger<AccountStorageService>.Instance, Options.Create(quota));
            var media = new Media { FileName = "video.mp4", ThumbnailFileName = "thumb.webp",
                Size = 100, ContentType = "video/mp4", CreatedBy = storage.Id, ExpiresAt = DateTime.UtcNow.AddHours(1) };
            db.Media.Add(media);
            await db.SaveChangesAsync(token);

            Task<Result<SubtitleModel>> Upload(string name = "file.vtt", string content = Vtt)
            {
                var bytes = Encoding.UTF8.GetBytes(content);
                return service.UploadSubtitleAsync(new UploadSubtitleFileRequest(media.Id, name,
                    new MemoryStream(bytes), bytes.Length, "en", "English"));
            }

            storage.Id = "stranger";
            Assert.IsType<NotFoundError>((await Upload()).Error);
            Assert.IsType<NotFoundError>((await service.RemoveSubtitleAsync(media.Id)).Error);
            storage.Id = "owner";
            Assert.False((await Upload("bad.exe")).IsSuccess);
            Assert.False((await Upload(content: "")).IsSuccess);
            Assert.False((await Upload(content: "invalid")).IsSuccess);
            quota.MaxSubtitleBytes = 2;
            Assert.False((await Upload()).IsSuccess);
            quota.MaxSubtitleBytes = 1024;
            media.Status = MediaStatus.Pending;
            Assert.False((await Upload()).IsSuccess);
            media.Status = MediaStatus.Uploaded;
            media.FileName = "image.webp";
            Assert.False((await Upload()).IsSuccess);
            media.FileName = "video.mp4";
            Assert.True((await Upload()).IsSuccess);
            var original = Assert.Single(storage.Keys);
            var overview = await service.GetStorageOverview();
            Assert.Equal(100 + Vtt.Length, overview.storageUse);
            Assert.Equal("vtt", Assert.Single(overview.medias).Subtitle!.Format);
            quota.LimitUsagePerUser = 100 + Vtt.Length;
            Assert.False((await Upload("test.ass", Ass)).IsSuccess);
            Assert.True((await Upload()).IsSuccess);
            Assert.DoesNotContain(original, storage.Keys);
            quota.LimitUsagePerUser = 1024;
            var srt = await Upload("sample.SRT", Srt);
            Assert.Equal("srt", srt.Data?.Format);
            Assert.Equal(Encoding.UTF8.GetByteCount(Srt), srt.Data!.Size);
            Assert.EndsWith(".srt", Assert.Single(storage.Keys));
            storage.FailUpload = true;
            Assert.False((await Upload()).IsSuccess);
            Assert.Contains((await db.MediaSubtitles.SingleAsync(token)).FileName, storage.Keys);
            storage.FailUpload = false;
            Assert.True((await Upload("test.ssa", Ass)).IsSuccess);
            Assert.True((await service.RemoveSubtitleAsync(media.Id)).IsSuccess);
            Assert.True((await service.RemoveSubtitleAsync(media.Id)).IsSuccess);
            Assert.Empty(storage.Keys);
            Assert.True((await Upload()).IsSuccess);
            await using (var competitor = new ApplicationDbContext(options))
            {
                var stale = await competitor.MediaSubtitles.SingleAsync(token);
                Assert.True((await Upload("test.ass", Ass)).IsSuccess);
                stale.FileName = "stale.ass";
                await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => competitor.SaveChangesAsync(token));
            }

            Assert.True((await service.RemoveMedia(media.Id)).IsSuccess);
            Assert.Empty(storage.Keys);
            Assert.False(await db.MediaSubtitles.AnyAsync(token));
            media.Id = Guid.NewGuid();
            media.Subtitle = null;
            db.Media.Add(media);
            await db.SaveChangesAsync(token);
            Assert.True((await Upload()).IsSuccess);
            media.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync(token);
            Assert.False((await Upload()).IsSuccess);
            await new MediaCleanupJob(db, storage, NullLogger<MediaCleanupJob>.Instance, storage).DeleteMedia(media.Id);
            Assert.Empty(storage.Keys);
            Assert.False(await db.MediaSubtitles.AnyAsync(token));
            Assert.False(await db.Media.AnyAsync(token));
        }
        finally
        {
            await db.Database.ExecuteSqlRawAsync(dropSchema, CancellationToken.None);
        }
    }

    private sealed class Storage : IStorageService, ICurrentUserService, IBackgroundService
    {
        public string Id { get; set; } = "owner";
        public string? Name => null;
        public string? Role => null;
        public string? IpAddress => null;
        public string? ProfilePicUrl => null;
        public (string?, string?) Country => default;
        public HashSet<string> Keys { get; } = [];
        public bool FailUpload { get; set; }
        public string GetPublicUrl(string filePath) => "https://example.org/" + filePath;
        public Task<UploadedFile> UploadAsync(Stream input, string key, string type)
        {
            if (FailUpload) throw new IOException();
            Keys.Add(key);
            return Task.FromResult(new UploadedFile(key, GetPublicUrl(key), "test", type, input.Length, null));
        }
        public Task DeleteAsync(string fileName) { Keys.Remove(fileName); return Task.CompletedTask; }
        public string Enqueue(Expression<Action> methodCall) { methodCall.Compile()(); return "test"; }
        public string Schedule(Expression<Action> methodCall, TimeSpan delay) => throw new NotSupportedException();
        public bool Delete(string jobId) => throw new NotSupportedException();
        public Task<UploadedFile> GetFileMetadataAsync(string fileName) => throw new NotSupportedException();
        public Task<string> GetPresignedUrl(string name, string type, DateTime expiresAt) => throw new NotSupportedException();
        public Task<UploadedFile?> GetPartialVideoAsync(string name, long start, long end) => throw new NotSupportedException();
    }
}

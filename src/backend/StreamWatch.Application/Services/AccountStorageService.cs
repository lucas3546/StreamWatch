using HeyRed.Mime;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Sqids;
using StreamWatch.Application.Common.Helpers;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Responses;
using StreamWatch.Core.Constants;
using StreamWatch.Core.Entities;
using StreamWatch.Core.Enums;
using StreamWatch.Core.Errors;
using StreamWatch.Core.Options;

namespace StreamWatch.Application.Services;

public class AccountStorageService : IAccountStorageService
{
    private readonly IApplicationDbContext _context;
    private readonly IStorageService _storageService;
    private readonly IBackgroundService _backgroundService;
    private readonly ICurrentUserService _currentUserService;
    private readonly IMediaProcessingService _mediaProcessingService;
    private readonly ILogger<AccountStorageService> _logger;
    private readonly SqidsEncoder<int> _sqids;
    private readonly IOptions<S3StorageOptions> _options;

    public AccountStorageService(IStorageService storageService, IApplicationDbContext context, IBackgroundService backgroundService, ICurrentUserService currentUserService, IMediaProcessingService mediaProcessingService, SqidsEncoder<int> squids, ILogger<AccountStorageService> logger, IOptions<S3StorageOptions> options)
    {
        _storageService = storageService;
        _context = context;
        _backgroundService = backgroundService;
        _currentUserService = currentUserService;
        _mediaProcessingService = mediaProcessingService;
        _sqids = squids;
        _logger = logger;
        _options = options;
    }

    public async Task<Result<GetPresignedUrlResponse>> GetPresignedUrl(GetPresignedUrlRequest request)
    {
        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Id);

        var usedStorage = await UsedStorageAsync();

        if (request.Size <= 0 || usedStorage + request.Size > _options.Value.LimitUsagePerUser)
        {
            return Result<GetPresignedUrlResponse>.Failure(new ValidationError("LimitUserStorageExceeded", "You don't have enough storage space."));
        }

        var expiration = DateTime.UtcNow.AddMinutes(40);

        var fileName = Path.GetFileNameWithoutExtension(request.FileName) + $"_{new Random().Next(1, 1000000)}" + Path.GetExtension(request.FileName);

        var contentType = ContentTypeHelper.GetContentType(fileName);

        var presignedUrl = await _storageService.GetPresignedUrl(fileName, contentType, expiration);

        var headers = new Dictionary<string, string>()
        {
            ["Content-Type"] = contentType
        };

        var media = new Media()
        {
            FileName = fileName,
            ThumbnailFileName = "",
            Status = MediaStatus.Pending,
            Size = request.Size,
            ContentType = contentType,
            ExpiresAt = expiration,
        };

        await _context.Media.AddAsync(media);

        await _context.SaveChangesAsync(CancellationToken.None);

        var response = new GetPresignedUrlResponse(presignedUrl, "PUT", headers, media.Id, expiration);

        _logger.LogInformation("Generated presigned url for User={userId}", _currentUserService.Id);

        return Result<GetPresignedUrlResponse>.Success(response);
    }



    public async Task<Result<UploadImageResponse>> UploadImageAsync(UploadImageRequest request)
    {
        var tempVideoPath = Path.Combine("wwwroot", "temp", $"{request.fileName}");

        try
        {
            using (var outputFileStream = new FileStream(tempVideoPath, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                await request.Image.CopyToAsync(outputFileStream);
            }

            //Validate video
            var mimetype = MimeGuesser.GuessMimeType(tempVideoPath);

            if (!SupportedImageFormats.Values.Contains(mimetype))
            {
                return Result<UploadImageResponse>.Failure(new ValidationError("File format is not supported!"));
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Some error has ocurred when processing image");

            return Result<UploadImageResponse>.Failure(new UnexpectedError("Some error has ocurred when processing image"));
        }
        finally
        {
            if (File.Exists(tempVideoPath))
            {
                File.Delete(tempVideoPath);
            }
        }

        request.Image.Position = 0;
        //Process and upload thumbnail
        string thumbnailFileName = "thumb_" + Guid.NewGuid() + ".webp";

        Stream thumbnailStream;

        if (request.contentType == "image/gif" || request.contentType == "image/webp")
        {
            thumbnailStream = await _mediaProcessingService.GenerateThumbnailFromImageAsync(request.Image, true);
        }
        else
        {
            thumbnailStream = await _mediaProcessingService.GenerateThumbnailFromImageAsync(request.Image);
        }

        UploadedFile thumb = await _storageService.UploadAsync(thumbnailStream, thumbnailFileName, "image/webp");

        await thumbnailStream.DisposeAsync();

        //Process and upload original file
        string? originalFileName = null;

        UploadedFile? originalFile = null;

        if (!request.UploadOnlyThumbnail)
        {
            originalFileName = Guid.NewGuid() + ".webp";

            Stream profilePicStream = await _mediaProcessingService.GenerateThumbnailFromImageAsync(request.Image); ;


            originalFile = await _storageService.UploadAsync(profilePicStream, originalFileName, "image/webp");

            await profilePicStream.DisposeAsync();
        }

        //Save in database 
        var media = new Media
        {
            FileName = originalFileName ?? thumbnailFileName,
            ThumbnailFileName = thumb.FileName,
            Size = Convert.ToDecimal(originalFile?.Size ?? thumb.Size),
            BucketName = thumb.BucketName,
            ContentType = thumb.ContentType,
            ExpiresAt = request.ExpiresAt,
            Status = MediaStatus.Uploaded
        };

        await _context.Media.AddAsync(media);

        await _context.SaveChangesAsync(CancellationToken.None);

        var response = new UploadImageResponse(originalFile?.PublicUrl ?? thumb.PublicUrl, thumb.PublicUrl, media.BucketName, media.Size, media.Id, media.ExpiresAt);

        return Result<UploadImageResponse>.Success(response);
    }



    public async Task<Result> SetMediaFileUploaded(SetMediaFileUploadedRequest request)
    {
        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Id);

        var media = await _context.Media.FirstOrDefaultAsync(x => x.Id == request.MediaId
            && x.CreatedBy == _currentUserService.Id && x.Status == MediaStatus.Pending && x.ExpiresAt > DateTime.UtcNow);

        if (media is null)
        {
            return Result.Failure(new NotFoundError("Media not found"));
        }

        if (await UsedStorageAsync() + media.Size > _options.Value.LimitUsagePerUser)
        {
            return Result.Failure(new ValidationError("You don't have enough storage space."));
        }

        //Validate metadata
        var objectMetadata = await _storageService.GetFileMetadataAsync(media.FileName);

        if (media.Size != objectMetadata.Size)
        {
            return Result.Failure(new ValidationError("File size does not match"));
        }

        if (media.ContentType != objectMetadata.ContentType)
        {
            return Result.Failure(new ValidationError("File content type does not match"));
        }

        var tempVideoPath = Path.Combine("wwwroot", "temp", media.FileName);

        UploadedFile? uploadedVideo;

        try
        {
            // Download partial file
            uploadedVideo = await _storageService.GetPartialVideoAsync(media.FileName, 0, 2_000_000); //2mb


            if (uploadedVideo is null || uploadedVideo?.Stream is null)
            {
                return Result.Failure(new NotFoundError("The video has not been found"));
            }

            // Save temp file
            await using (var fs = new FileStream(
                tempVideoPath,
                FileMode.Create,
                FileAccess.Write,
                FileShare.None))
            {
                await uploadedVideo.Stream.CopyToAsync(fs);
            }

            // Validate mimetype
            var mimeType = MimeGuesser.GuessMimeType(tempVideoPath);
            if (mimeType != media.ContentType)
            {
                await _storageService.DeleteAsync(media.FileName);
                return Result.Failure(new ValidationError("File type does not match"));
            }

            // Thumbnail generation is optional once the uploaded file passes validation.
            await using var thumbStream = await TryGenerateVideoThumbnailAsync(uploadedVideo.PublicUrl);
            if (thumbStream is not null && thumbStream.Length > 0)
            {
                var thumbName = $"{Guid.NewGuid()}.webp";
                var uploadedThumbnail = await _storageService.UploadAsync(thumbStream, thumbName, "image/webp");
                media.ThumbnailFileName = uploadedThumbnail.FileName;
            }

            media.Status = MediaStatus.Uploaded;
            media.BucketName = uploadedVideo.BucketName;
            media.ExpiresAt = DateTime.UtcNow.AddHours(24);

            _context.Media.Update(media);

            await _context.SaveChangesAsync(CancellationToken.None);

            _logger.LogInformation("The Media={mediaId} has been marked as uploaded, by the User={userId}", media.Id, _currentUserService.Id);

            return Result.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error while processing uploaded media");
            return Result.Failure(new UnexpectedError("Error processing media file"));
        }
        finally
        {
            if (File.Exists(tempVideoPath))
            {
                File.Delete(tempVideoPath);
            }
        }
    }


    private async Task<Stream?> TryGenerateVideoThumbnailAsync(string videoUrl)
    {
        try
        {
            return await _mediaProcessingService.GenerateThumbnailFromVideoUrlAsync(videoUrl);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Could not generate a thumbnail for the uploaded video");
            return null;
        }
    }

    public async Task<IEnumerable<MediaModel>> GetAllMediaFiles()
    {
        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Id);

        var files = await _context.Media.AsNoTracking().Where(x => x.CreatedBy == _currentUserService.Id)
            .Select(o => new MediaModel(o.FileName, o.ThumbnailFileName)).ToListAsync();

        var videoFiles = files.Where(f => ContentTypeHelper.IsVideo(f.FileName)).ToList();

        return videoFiles;
    }

    public async Task<Result> RemoveMedia(Guid mediaId)
    {
        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Id);

        var media = await _context.Media.Include(x => x.Subtitle).FirstOrDefaultAsync(x => x.Id == mediaId);

        if (media is null)
        {
            return Result.Failure(new NotFoundError("NotFound", "Media not found"));
        }

        if (
            _currentUserService.Id != media.CreatedBy &&
            _currentUserService.Role != Roles.Admin &&
            _currentUserService.Role != Roles.Mod
        )
        {
            return Result.Failure(
                new NotFoundError("NotFound", "Media not found")
            );
        }

        var subtitleKey = media.Subtitle?.FileName;
        _context.Media.Remove(media);
        await _context.SaveChangesAsync(CancellationToken.None);

        QueueDeletion(media.FileName);
        QueueDeletion(media.ThumbnailFileName);
        QueueDeletion(subtitleKey);

        _logger.LogInformation("Media removed by user, MediaId={id}", mediaId);

        return Result.Success();
    }


    public async Task<GetStorageOverviewResponse> GetStorageOverview()
    {
        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Id);

        var medias = await _context.Media.AsNoTracking().Include(x => x.Subtitle).Where(x => x.CreatedBy == _currentUserService.Id && x.Status == MediaStatus.Uploaded).ToListAsync();

        var filteredMedias = medias.Where(f => ContentTypeHelper.IsVideo(f.FileName)).ToList();

        var videoFiles = filteredMedias.Select(ToMediaModel).ToList();

        decimal storageUse = medias.Sum(x => x.Size + (x.Subtitle?.Size ?? 0));

        var response = new GetStorageOverviewResponse(storageUse, _options.Value.LimitUsagePerUser, videoFiles);

        return response;
    }

    public async Task<GetUserFullStorageOverviewResponse> GetUserFullStorageOverview(string accountId)
    {
        var medias = await _context.Media.AsNoTracking().Include(x => x.Subtitle).Where(x => x.CreatedBy == accountId && x.Status == MediaStatus.Uploaded).ToListAsync();

        var files = medias.Select(ToMediaModel).ToList();

        decimal storageUse = files.Sum(x => x.Size + (x.Subtitle?.Size ?? 0));

        var response = new GetUserFullStorageOverviewResponse(storageUse, files);

        return response;
    }

    public async Task<GetLatestMediaResponse> GetLatestMedia(
        int offset, int pageSize, CancellationToken cancellationToken)
    {
        var uploads = await _context.Media.AsNoTracking()
            .Include(media => media.Subtitle)
            .Where(media => media.Status == MediaStatus.Uploaded)
            .Join(
                _context.Users.AsNoTracking(),
                media => media.CreatedBy,
                uploader => uploader.Id,
                (media, uploader) => new
                {
                    Media = media,
                    UploaderId = uploader.Id,
                    UploaderName = uploader.UserName
                })
            .OrderByDescending(upload => upload.Media.CreatedAt)
            .ThenByDescending(upload => upload.Media.Id)
            .Skip(offset)
            .Take(pageSize + 1)
            .ToListAsync(cancellationToken);

        var items = uploads.Take(pageSize).Select(upload => new LatestMediaItem(
            ToMediaModel(upload.Media), upload.Media.FileName, upload.Media.ContentType,
            upload.Media.CreatedAt, upload.UploaderId, upload.UploaderName)).ToList();

        return new GetLatestMediaResponse(items, uploads.Count > pageSize);
    }

    private Task<decimal> UsedStorageAsync() =>
        _context.Media.Where(x => x.CreatedBy == _currentUserService.Id && x.Status == MediaStatus.Uploaded)
            .SumAsync(x => x.Size + (x.Subtitle == null ? 0 : x.Subtitle.Size));

    private ExtendedMediaModel ToMediaModel(Media media) =>
        new(media.Id, _storageService.GetPublicUrl(media.FileName), _storageService.GetPublicUrl(media.ThumbnailFileName),
            media.Size, media.ExpiresAt, ToModel(media.Subtitle));

    private SubtitleModel? ToModel(MediaSubtitle? subtitle) => subtitle == null ? null :
        new SubtitleModel(subtitle.Id, subtitle.OriginalFileName, _storageService.GetPublicUrl(subtitle.FileName),
            subtitle.Format.ToString().ToLowerInvariant(), subtitle.Language, subtitle.Label, subtitle.Size);

    private void QueueDeletion(string? key)
    {
        if (string.IsNullOrEmpty(key))
        {
            return;
        }

        try
        {
            _backgroundService.Enqueue(() => _storageService.DeleteAsync(key));
        }
        catch (Exception ex)
        {
            // The database mutation is already committed. Never roll back the replacement here.
            _logger.LogError(ex, "Failed to schedule storage cleanup");
        }
    }

    private async Task<Result<Media>> GetSubtitleParent(Guid mediaId)
    {
        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Id);
        var media = await _context.Media.Include(x => x.Subtitle)
            .FirstOrDefaultAsync(x => x.Id == mediaId && x.CreatedBy == _currentUserService.Id);
        if (media == null)
        {
            return Result<Media>.Failure(new NotFoundError("Media not found"));
        }

        if (media.Status != MediaStatus.Uploaded || media.ExpiresAt <= DateTime.UtcNow ||
            !ContentTypeHelper.IsVideo(media.FileName))
        {
            return Result<Media>.Failure(new ValidationError("Select an available uploaded video."));
        }

        return Result<Media>.Success(media);
    }

    public async Task<Result<SubtitleModel>> UploadSubtitleAsync(UploadSubtitleFileRequest request)
    {
        static Result<SubtitleModel> Invalid(string message) =>
            Result<SubtitleModel>.Failure(new ValidationError("file", message));

        var parent = await GetSubtitleParent(request.MediaId);
        if (parent.Data is not { } media)
        {
            return Result<SubtitleModel>.Failure(parent.Error!);
        }

        var name = Path.GetFileName(request.FileName.Replace('\\', '/')).Trim();
        var extension = Path.GetExtension(name).ToLowerInvariant();
        if (name.Length > 255 || name.Any(char.IsControl) || extension is not (".ass" or ".ssa" or ".vtt" or ".srt"))
        {
            return Invalid("Choose an SRT, VTT, ASS or SSA file.");
        }

        var format = Enum.Parse<SubtitleFormat>(extension[1..], true);
        if (request.Size <= 0 || request.Size > _options.Value.MaxSubtitleBytes)
        {
            return Invalid($"Choose a nonempty file up to {_options.Value.MaxSubtitleBytes} bytes.");
        }

        var bytes = new byte[(int)request.Size];
        if (await request.Content.ReadAtLeastAsync(bytes, bytes.Length, false) != bytes.Length ||
            request.Content.ReadByte() != -1)
        {
            return Invalid("Subtitle size does not match.");
        }

        var error = SubtitleValidationHelper.Validate(bytes, format, out var normalized);
        if (error != null)
        {
            return Invalid(error);
        }

        if (normalized.Length > _options.Value.MaxSubtitleBytes)
        {
            return Invalid("Subtitle exceeds the size limit after conversion to UTF-8.");
        }

        var projected = await UsedStorageAsync() - (media.Subtitle?.Size ?? 0) + normalized.Length;
        if (projected > _options.Value.LimitUsagePerUser)
        {
            return Invalid("You don't have enough storage space.");
        }

        var oldKey = media.Subtitle?.FileName;
        var key = $"subtitles/{media.Id}/{Guid.NewGuid()}{extension}";
        var contentType = ContentTypeHelper.GetContentType(key);
        try
        {
            using var stream = new MemoryStream(normalized);
            await _storageService.UploadAsync(stream, key, contentType);
            var subtitle = media.Subtitle ??= new MediaSubtitle
            {
                Id = Guid.NewGuid(),
                MediaId = media.Id,
                FileName = key,
                OriginalFileName = name,
                ContentType = contentType
            };
            subtitle.FileName = key;
            subtitle.OriginalFileName = name;
            subtitle.ContentType = contentType;
            subtitle.Format = format;
            subtitle.Size = normalized.Length;
            subtitle.Language = request.Language?.Trim();
            subtitle.Label = request.Label?.Trim();
            if (oldKey == null)
            {
                _context.MediaSubtitles.Add(subtitle);
            }

            await _context.SaveChangesAsync(CancellationToken.None);
        }
        catch (DbUpdateException ex)
        {
            QueueDeletion(key);
            _logger.LogWarning(ex, "Failed to save subtitle for {MediaId}", media.Id);
            return Invalid("Could not save the subtitle. Refresh the video list and try again.");
        }
        catch (Exception ex)
        {
            QueueDeletion(key);
            _logger.LogError(ex, "Subtitle upload failed for {MediaId}", media.Id);
            return Result<SubtitleModel>.Failure(new UnexpectedError("Could not upload subtitle."));
        }

        QueueDeletion(oldKey);
        return Result<SubtitleModel>.Success(ToModel(media.Subtitle)!);
    }

    public async Task<Result> RemoveSubtitleAsync(Guid mediaId)
    {
        var parent = await GetSubtitleParent(mediaId);
        if (parent.Data == null)
        {
            return Result.Failure(parent.Error!);
        }

        var subtitle = parent.Data.Subtitle;
        if (subtitle == null)
        {
            return Result.Success();
        }

        _context.MediaSubtitles.Remove(subtitle);
        try
        {
            await _context.SaveChangesAsync(CancellationToken.None);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure(new ValidationError("Subtitle changed. Refresh and try again."));
        }
        QueueDeletion(subtitle.FileName);
        return Result.Success();
    }
}

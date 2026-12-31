using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StreamWatch.Application.Common.Helpers;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Interfaces.Events;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Events.DomainEvents;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Responses;
using StreamWatch.Core.Cache;
using StreamWatch.Core.Entities;
using StreamWatch.Core.Enums;
using StreamWatch.Core.Errors;

namespace StreamWatch.Application.Services;

public class RoomService : IRoomService
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _user;
    private readonly ICategoryService _categories;
    private readonly IRoomRepository _roomRepository;
    private readonly IMediaProcessingService _mediaProcessingService;
    private readonly IStorageService _storageService;
    private readonly ILogger<RoomService> _logger;
    private readonly IEventBus _eventBus;
    private readonly IRealtimeMessengerService _realtimeMessengerService;

    public RoomService(IApplicationDbContext context, ICurrentUserService currentUserService, IRoomRepository roomRepository, ICategoryService categories, IMediaProcessingService processingService, IStorageService storageService, ILogger<RoomService> logger, IEventBus eventBus, IRealtimeMessengerService realtimeMessengerService)
    {
        _context = context;
        _categories = categories;
        _user = currentUserService;
        _roomRepository = roomRepository;
        _mediaProcessingService = processingService;
        _storageService = storageService;
        _logger = logger;
        _eventBus = eventBus;
        _realtimeMessengerService = realtimeMessengerService;
    }

    public async Task<Result<CreateRoomResponse>> CreateRoomAsync(CreateRoomRequest request)
    {
        ArgumentException.ThrowIfNullOrEmpty(_user.Id);

        ArgumentException.ThrowIfNullOrEmpty(_user.Name);

        var room = new RoomCache()
        {
            CommunityVoting = request.CommunityVoting,
            IsPaused = true,
            IsPublic = request.IsPublic,
            LeaderAccountId = _user.Id,
            CreatedByAccountId = _user.Id,
            LastLeaderUpdateTime = 0,
            CurrentVideoTime = 0,
            CreatedAt = DateTime.UtcNow,
            EmptySince = DateTimeOffset.UtcNow,
            IsPermanent = false,
            UsersCount = 0,
        };

        string videoTitle = "";
        if (request.Provider == RoomVideoProvider.Local)
        {
            
            if (request.MediaId is null)
            {
                return Result<CreateRoomResponse>.Failure(new ValidationError("MediaId cannon't be null"));
            }

            var media = await FindVideoAsync(request.MediaId, _user.Id);

            if (media is null)
            {
                return Result<CreateRoomResponse>.Failure(new ValidationError("Media not found"));
            }
            room.MediaId = media.Id;
            room.Subtitle = ToTrack(media.Subtitle);
            room.VideoUrl = _storageService.GetPublicUrl(media.FileName);
            room.ThumbnailUrl = _storageService.GetPublicUrl(media.ThumbnailFileName); ;
            room.VideoProvider = "Local";
            videoTitle = media.FileName;


        }
        else if (request.Provider == RoomVideoProvider.YouTube)
        {

            var video = await VideoUrlHelper.GetYouTubeVideoAsync(request.VideoUrl);
            if (video is null)
                return Result<CreateRoomResponse>.Failure(new ValidationError(nameof(request.VideoUrl), "Invalid YouTube URL."));

            room.VideoUrl = video.Url;
            room.ThumbnailUrl = video.ThumbnailUrl;
            room.VideoProvider = "YouTube";
            videoTitle = video.Title;
        }
        else
        {
            return Result<CreateRoomResponse>.Failure(new ValidationError("Invalid Provider"));
        }

        var playlistItem = new PlaylistVideoItem(room.VideoUrl, videoTitle, room.ThumbnailUrl, room.VideoProvider.ToString(), _user.Id, _user.Name);

        playlistItem.MediaId = room.MediaId;
        room.PlaylistVideoItems.Add(playlistItem);
        room.PlaylistItemId = playlistItem.Id;
        room.IsTitleAutomatic = request.Title is null;
        room.Title = request.Title ?? GetAutomaticTitle(playlistItem.VideoTitle);

        string roomId;
        await using (await _roomRepository.LockCategoryAsync(request.Category))
        {
            var categoryId = await _categories.ResolveIdAsync(request.Category);
            if (categoryId == null)
                return Result<CreateRoomResponse>.Failure(new ValidationError("category", "Select an existing category."));
            room.Category = categoryId;
            roomId = await _roomRepository.SaveAsync(room);
        }

        _logger.LogInformation("Room created successfully: RoomId={RoomId}, UserId={UserId}, Title={Title}", roomId, _user.Id, request.Title);

        var response = new CreateRoomResponse(roomId);

        await _eventBus.PublishAsync(new RoomCreatedEvent(room));

        return Result<CreateRoomResponse>.Success(response);
    }
    
    public async Task<Result> UpdateRoomAsync(UpdateRoomRequest request)
    {
        ArgumentException.ThrowIfNullOrEmpty(_user.Id);

        await using var assignment = await _roomRepository.LockCategoryAsync(request.Category);
        await using var lease = await _roomRepository.LockAsync(request.Id);
        var room = await _roomRepository.GetByIdAsync(request.Id);

        if (room is null) return Result.Failure(new NotFoundError("Room not found!"));

        if (_user.Id != room.LeaderAccountId) return Result.Failure(new ValidationError("You are not the leader of the room"));

        room.IsTitleAutomatic = request.Title is null;
        var currentVideo = room.PlaylistVideoItems.FirstOrDefault(item => item.Id == room.PlaylistItemId);
        room.Title = request.Title ?? GetAutomaticTitle(currentVideo?.VideoTitle);
        var categoryId = await _categories.ResolveIdAsync(request.Category);
        if (categoryId == null) return Result.Failure(new ValidationError("category", "Select an existing category."));
        room.Category = categoryId;
        room.IsPublic = request.IsPublic;
        return await SaveSettingsAsync(room, request.CommunityVoting);
    }

    public async Task<IEnumerable<RoomVotingSettings>> GetVotingSettingsAsync()
    {
        ArgumentException.ThrowIfNullOrEmpty(_user.Id);
        var rooms = await _roomRepository.GetLedRoomsAsync(_user.Id);
        return rooms.Select(room => new RoomVotingSettings(room.Id.ToString(), room.Title, room.CommunityVoting));
    }

    public async Task<Result> UpdateVotingAsync(string roomId, bool enabled)
    {
        if (!Ulid.TryParse(roomId, out var id) || id.ToString() != roomId)
            return Result.Failure(new ValidationError("Invalid room id"));
        await using var lease = await _roomRepository.LockAsync(roomId);
        var room = await _roomRepository.GetByIdAsync(roomId);
        if (room == null) return Result.Failure(new NotFoundError("Room not found"));
        if (room.LeaderAccountId != _user.Id)
            return Result.Failure(new ValidationError("Only the leader can change voting"));
        return await SaveSettingsAsync(room, enabled);
    }

    private async Task<Result> SaveSettingsAsync(RoomCache room, bool? enabled)
    {
        if (enabled.HasValue && enabled.Value != room.CommunityVoting)
        {
            room.CommunityVoting = enabled.Value;
            room.ResetVotes();
        }

        await _roomRepository.UpdateAsync(room);

        await _realtimeMessengerService.SendToGroupAsync(room.Id.ToString(), "RoomUpdated",
            new RoomUpdatedModel(room.Title, room.Category, room.IsPublic, room.IsTitleAutomatic, room.CommunityVoting, room.VotingRound));

        _logger.LogInformation("Room updated successfully: RoomId={RoomId}, UserId={UserId}, Title={Title}", room.Id, _user.Id, room.Title);

        return Result.Success();
    }

    public async Task<Result<PlaylistVideoItem>> AddVideoToPlaylist(AddVideoToPlaylistRequest request)
    {
        ArgumentException.ThrowIfNullOrEmpty(_user.Id);

        ArgumentException.ThrowIfNullOrEmpty(_user.Name);

        var playlistVideoItem = new PlaylistVideoItem();

        if (request.Provider == RoomVideoProvider.Local)
        {
            var media = await FindVideoAsync(request.MediaId, _user.Id);

            if (media is null) return Result<PlaylistVideoItem>.Failure(new NotFoundError("Media not found!"));

            playlistVideoItem.MediaId = media.Id;
            playlistVideoItem.VideoTitle = media.FileName;
            playlistVideoItem.VideoUrl = _storageService.GetPublicUrl(media.FileName);
            playlistVideoItem.ThumbnailUrl = _storageService.GetPublicUrl(media.ThumbnailFileName);
            playlistVideoItem.Provider = "Local";
        }
        else if (request.Provider == RoomVideoProvider.YouTube)
        {
            var video = await VideoUrlHelper.GetYouTubeVideoAsync(request.VideoUrl);
            if (video is null)
                return Result<PlaylistVideoItem>.Failure(new ValidationError(nameof(request.VideoUrl), "Invalid YouTube URL."));

            playlistVideoItem.VideoUrl = video.Url;
            playlistVideoItem.ThumbnailUrl = video.ThumbnailUrl;
            playlistVideoItem.Provider = "YouTube";
            playlistVideoItem.VideoTitle = video.Title;
        }

        playlistVideoItem.AccountId = _user.Id;
        playlistVideoItem.UserName = _user.Name;

        await using var lease = await _roomRepository.LockAsync(request.RoomId);
        var room = await _roomRepository.GetByIdAsync(request.RoomId);
        if (room is null) return Result<PlaylistVideoItem>.Failure(new NotFoundError("Room not found!"));
        if (await _roomRepository.IsUserBlockedAsync(request.RoomId, _user.Id))
            return Result<PlaylistVideoItem>.Failure(new ValidationError("You are blocked from this room."));

        room.PlaylistVideoItems.Add(playlistVideoItem);

        await _roomRepository.UpdateAsync(room);

        await _realtimeMessengerService.SendToGroupAsync(request.RoomId, "NewPlaylistVideo", playlistVideoItem);

        return Result<PlaylistVideoItem>.Success(playlistVideoItem);

    }

    public async Task<Result> SetVoteAsync(SetPlaylistVoteRequest request)
    {
        ArgumentException.ThrowIfNullOrEmpty(_user.Id);
        var room = await _roomRepository.GetByIdAsync(request.RoomId);
        if (room == null) return Result.Failure(new NotFoundError("Room not found"));
        var previous = room.Votes.Find(vote => vote.UserId == _user.Id);
        if (!room.SetVote(_user.Id, request.VotingRound, request.PlaylistItemId))
            return Result.Failure(new ValidationError("Vote not allowed"));
        if (previous?.PlaylistItemId != request.PlaylistItemId)
        {
            await _roomRepository.UpdateAsync(room);
            await SendVotesAsync(room);
        }
        return Result.Success();
    }

    private Task SendVotesAsync(RoomCache room) =>
        _realtimeMessengerService.SendToGroupAsync(room.Id.ToString(), "PlaylistVotesUpdated",
            new { room.Id, room.VotingRound, room.Votes });

    public async Task<Result<RoomCache>> ChangeVideoFromPlaylistItemAsync(ChangeVideoFromPlaylistItemRequest request)
    {
        var room = await _roomRepository.GetByIdAsync(request.RoomId);
        
        if (room is null) return Result<RoomCache>.Failure(new NotFoundError("Room not found!"));

        if(room.LeaderAccountId != _user.Id) return Result<RoomCache>.Failure(new ValidationError("You are not the leader of this room"));

        if (request.VideoRevision != room.VideoRevision)
            return Result<RoomCache>.Failure(new ValidationError("Video has changed"));

        var automatic = request.PlaylistItemId == null;
        var videoItem = automatic ? room.NextVideo() :
            room.PlaylistVideoItems.FirstOrDefault(x => x.Id == request.PlaylistItemId);
        if (automatic && videoItem == null) return Result<RoomCache>.Success(room);

        if (videoItem is null) return Result<RoomCache>.Failure(new NotFoundError("Playlist item not found"));
        Media? video = null;
        if (videoItem.MediaId.HasValue)
        {
            video = await FindVideoAsync(videoItem.MediaId, videoItem.AccountId);
            if (video == null) return Result<RoomCache>.Failure(new NotFoundError("Video is no longer available."));
        }
        room.MediaId = videoItem.MediaId;
        room.Subtitle = ToTrack(video?.Subtitle);
        room.PlaylistItemId = videoItem.Id;
        room.VideoRevision++;
        room.PlaybackVersion++;
        room.LastLeaderUpdateTime = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if (room.IsTitleAutomatic)
            room.Title = GetAutomaticTitle(videoItem.VideoTitle);

        room.VideoUrl = videoItem.VideoUrl;
        room.VideoProvider = videoItem.Provider;
        room.ThumbnailUrl = videoItem.ThumbnailUrl;
        room.CurrentVideoTime = 0;
        room.IsPaused = !room.CommunityVoting;
        room.ResetVotes();

        await _roomRepository.UpdateAsync(room);

        return Result<RoomCache>.Success(room);
    }
    public async Task<RoomCache?> GetRoomByIdAsync(string roomId)
    {
        return await _roomRepository.GetByIdAsync(roomId);
    }

    public async Task<PaginatedList<GetPagedRoomItemResponse>> GetPagedRooms(GetPagedRoomsRequest request)
    {
        var category = await _categories.ResolveIdAsync(request.Category, allowAll: true);
        if (category == null) return new PaginatedList<GetPagedRoomItemResponse>([], request.PageNumber, request.PageSize, 0);

        var rooms = await _roomRepository.GetPagedAsync(request.PageNumber, request.PageSize, category, request.IncludeNswf, request.OrderBy);

        var totalItems = await _roomRepository.CountAsync();

        var dtos = rooms.Select(x => new GetPagedRoomItemResponse(x.Id.ToString(), x.Title, x.Category, x.ThumbnailUrl, x.UsersCount, x.VideoProvider.ToString(), x.CreatedAt, x.IsPublic));

        var response = new PaginatedList<GetPagedRoomItemResponse>(dtos, request.PageNumber, request.PageSize, totalItems);

        return response;
    }



    public async Task<RoomCache> ChangeRoomLeader(string userId, RoomCache room)
    {
        var removed = room.Votes.RemoveAll(vote => vote.UserId == userId);
        room.LeaderAccountId = userId;
        room.PlaybackVersion++;

        await _roomRepository.UpdateAsync(room);
        if (removed > 0) await SendVotesAsync(room);

        return room;
    }

    public async Task<RoomCache> IncrementUserCount(RoomCache room)
    {
        room.UsersCount++;
        room.EmptySince = null;

        await _roomRepository.UpdateAsync(room);
        
        return room;
    }

    public async Task<RoomCache> DecreaseUserCount(RoomCache room, string userId)
    {
        var removed = room.Votes.RemoveAll(vote => vote.UserId == userId);
        room.UsersCount--;

        if (room.UsersCount <= 0)
        {
            room.UsersCount = 0;
            room.IsPaused = true;
            room.PlaybackVersion++;
            room.EmptySince = DateTimeOffset.UtcNow;
            room.ResetVotes();
        }

        await _roomRepository.UpdateAsync(room);
        if (removed > 0) await SendVotesAsync(room);
        
        return room;
    }

    public async Task<Result<RoomCache>> UpdateVideoStateAsync(UpdateVideoStateRequest request)
    {
        var room = await _roomRepository.GetByIdAsync(request.RoomId);
        if (room is null) return Result<RoomCache>.Failure(new NotFoundError("Room not found"));

        if(room.LeaderAccountId != _user.Id) return Result<RoomCache>.Failure(new ValidationError("You are not the leader of this room"));

        if (request.VideoRevision != room.VideoRevision || request.PlaylistItemId != room.PlaylistItemId)
            return Result<RoomCache>.Failure(new ValidationError("Video has changed"));

        room.PlaybackVersion++;
        room.CurrentVideoTime = request.CurrentTimestamp;
        room.LastLeaderUpdateTime = Math.Min(request.SentAt, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
        room.IsPaused = request.IsPaused;

        await _roomRepository.UpdateAsync(room);

        return Result<RoomCache>.Success(room);
    }

    public async Task SendMessageToChatAsync(SendMessageRequest request, string? imageUrl)
    {
        var message = CreateChatMessage(request, imageUrl, isWhisper: false);
        await _realtimeMessengerService.SendToGroupAsync(request.RoomId, "ReceiveMessage", message);
    }

    public async Task SendWhisperToChatAsync(SendMessageRequest request, string? imageUrl, string targetConnectionId)
    {
        var message = CreateChatMessage(request, imageUrl, isWhisper: true);
        await _realtimeMessengerService.SendToClientAsync(targetConnectionId, "ReceiveMessage", message);
    }

    private RoomMessageModel CreateChatMessage(SendMessageRequest request, string? imageUrl, bool isWhisper)
    {
        var (countryCode, countryName) = _user.Country;

        return new RoomMessageModel(
            isNotification: false,
            text: request.Message,
            userName: _user.Name,
            countryCode: countryCode,
            countryName: countryName,
            image: imageUrl,
            userId: _user.Id,
            replyToMessageId: request.ReplyToMessageId,
            isWhisper: isWhisper,
            profilePicUrl: _user.ProfilePicUrl
        );
    }

    private static string GetAutomaticTitle(string? videoTitle) =>
        string.IsNullOrWhiteSpace(videoTitle) ? "Untitled room" : videoTitle.Trim();

    private async Task<Media?> FindVideoAsync(Guid? id, string? owner)
    {
        if (id == null || string.IsNullOrEmpty(owner)) return null;
        var media = await _context.Media.AsNoTracking().Include(x => x.Subtitle)
            .FirstOrDefaultAsync(x => x.Id == id && x.CreatedBy == owner && x.Status == MediaStatus.Uploaded
                && (x.ExpiresAt == null || x.ExpiresAt > DateTime.UtcNow));
        return media != null && ContentTypeHelper.IsVideo(media.FileName) ? media : null;
    }

    private SubtitleTrack? ToTrack(MediaSubtitle? subtitle) => subtitle == null ? null :
        new SubtitleTrack(_storageService.GetPublicUrl(subtitle.FileName),
            subtitle.Format.ToString().ToLowerInvariant(), subtitle.Language, subtitle.Label);

    public async Task<SubtitleTrack?> GetCurrentSubtitleAsync(RoomCache room)
    {
        if (room.MediaId == null) return null;
        var subtitle = await _context.Media.AsNoTracking().Where(x => x.Id == room.MediaId
            && x.Status == MediaStatus.Uploaded && (x.ExpiresAt == null || x.ExpiresAt > DateTime.UtcNow))
            .Select(x => x.Subtitle).FirstOrDefaultAsync();
        return ToTrack(subtitle);
    }
}

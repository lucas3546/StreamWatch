using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using StreamWatch.Api.Infraestructure.Extensions;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Services;
using StreamWatch.Application.Responses;
using StreamWatch.Core.Cache;
using Swashbuckle.AspNetCore.Annotations;

namespace StreamWatch.Api.Controllers.v1;

[ApiController]
[Route("v1/[controller]/")]
public class RoomsController : ControllerBase
{
    private readonly IRoomService _roomService;
    private readonly IRoomInvitationService _roomInvitationService;
    private readonly IAccountStorageService _accountStorageService;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<RoomsController> _logger;
    private readonly IUserSessionService _userSessionService;

    public RoomsController(
        IRoomService roomService,
        IRoomInvitationService roomInvitationService,
        IAccountStorageService accountStorageService,
        ICurrentUserService currentUserService,
        ILogger<RoomsController> logger,
        IUserSessionService userSessionService
    )
    {
        _roomService = roomService;
        _roomInvitationService = roomInvitationService;
        _accountStorageService = accountStorageService;
        _currentUserService = currentUserService;
        _logger = logger;
        _userSessionService = userSessionService;
    }

    [HttpPost("create")]
    [Authorize(Policy = ConfigureServices.AuthenticatedAccount)]
    [EnableRateLimiting(ConfigureServices.RoomCreationLimit)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    [SwaggerOperation(Description = "Category must be an id returned by GET /v1/categories. CommunityVoting defaults to false (leader only). Omit the title or leave it blank to follow the current video. A custom title must contain 4 to 40 characters after trimming.")]
    [ProducesResponseType(typeof(CreateRoomResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CreateRoomResponse>> Create(CreateRoomRequest request)
    {
        _logger.LogInformation("Creating a room {@Request}", request);

        var response = await _roomService.CreateRoomAsync(request);

        return response.ToActionResult(HttpContext);
    }

    [HttpPut("update")]
    [SwaggerOperation(Description = "Category must be an id returned by GET /v1/categories. Changing CommunityVoting clears votes. Omit it to preserve the mode. Set a custom title of 4 to 40 characters after trimming. Omit the title or send null or blank to immediately resume following the current video.")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> Update(UpdateRoomRequest request)
    {
        var response = await _roomService.UpdateRoomAsync(request);

        return response.ToActionResult(HttpContext);
    }

    [Authorize]
    [HttpGet("voting")]
    [SwaggerOperation(Description = "List next-video settings for rooms you lead.")]
    public async Task<ActionResult<IEnumerable<RoomVotingSettings>>> Voting() =>
        Ok(await _roomService.GetVotingSettingsAsync());

    [Authorize]
    [HttpPut("{roomId}/voting")]
    [SwaggerOperation(Description = "Leader only. Enable community voting or disable it for leader-only selection. Changing mode clears votes.")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> UpdateVoting(string roomId, [FromQuery, Microsoft.AspNetCore.Mvc.ModelBinding.BindRequired] bool enabled) =>
        (await _roomService.UpdateVotingAsync(roomId, enabled)).ToActionResult(HttpContext);

    [HttpGet("paged")]
    [SwaggerOperation(Description = "Filter by category id or All. Response categories are stable ids.")]
    [ProducesResponseType(typeof(PaginatedList<GetPagedRoomItemResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<PaginatedList<GetPagedRoomItemResponse>>> GetPaged([FromQuery] GetPagedRoomsRequest request)
    {
        _logger.LogInformation("Fetching paged rooms with filter: {@Request}", request);
        var response = await _roomService.GetPagedRooms(request);

        return Ok(response);
    }


    [HttpPost("send-message")]
    [Authorize(Policy = ConfigureServices.AuthenticatedAccount)]
    [EnableRateLimiting(ConfigureServices.MessageSendingLimit)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> SendMessageAsync([FromForm] SendMessageRequest request,
        [FromServices] IRoomRepository rooms)
    {
        _logger.LogInformation("Sending a message to the room Room={@RoomId} from UserId={@UserId}", request.RoomId, _currentUserService.Id);

        ArgumentException.ThrowIfNullOrEmpty(_currentUserService.Name);

        var room = await _roomService.GetRoomByIdAsync(request.RoomId);

        if (room is null)
        {
            return NotFound();
        }

        var accountId = _currentUserService.Id;
        if (accountId == null)
            return Forbid();

        string? uploadedFileName = null;

        if (request.Image != null)
        {
            if (await rooms.IsUserBlockedAsync(request.RoomId, accountId))
                return Forbid();

            var uploadedFile = await _accountStorageService.UploadImageAsync(new UploadImageRequest(
                request.Image.FileName,
                request.Image.ContentType,
                request.Image.OpenReadStream(),
                UploadOnlyThumbnail: true,
                DateTime.UtcNow.AddMinutes(10)
            ));

            if (!uploadedFile.IsSuccess)
            {
                return BadRequest(uploadedFile.Error);
            }

            uploadedFileName = uploadedFile.Data?.thumbPublicUrl;
        }

        // The upload can take time. Serialize the final check and send with a concurrent kick.
        await using var lease = await rooms.LockAsync(request.RoomId, HttpContext.RequestAborted);
        if (await rooms.IsUserBlockedAsync(request.RoomId, accountId))
            return Forbid();

        if (request.Message.StartsWith("/wh "))
        {

            var parts = request.Message.Substring(4).Split(' ', 2);

            if (parts.Length != 2)
            {
                return BadRequest();
            }

            var targetUser = await _userSessionService.GetUserSessionByNameInRoomAsync(request.RoomId, parts[0]);

            if (targetUser == null)
            {
                return BadRequest("User not found to whisper!");
            }

            request.Message = parts[1];

            await _roomService.SendWhisperToChatAsync(request, uploadedFileName, targetUser.ConnectionId);

        }
        else
        {
            await _roomService.SendMessageToChatAsync(request, uploadedFileName);
        }

        return Ok();
    }

    [HttpPost("playlist/add")]
    [Authorize]
    [ProducesResponseType(typeof(PlaylistVideoItem), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<PlaylistVideoItem>> AddVideoToPlaylist(AddVideoToPlaylistRequest request)
    {
        var result = await _roomService.AddVideoToPlaylist(request);

        return result.ToActionResult(HttpContext);
    }

    [HttpPost("invite")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> InviteFriendToRoom(InviteToRoomRequest request)
    {
        var result = await _roomInvitationService.InviteToRoomAsync(request);

        return result.ToActionResult(HttpContext);
    }

    [HttpDelete("remove/{roomId}")]
    [Authorize(Policy = "Moderation")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> Remove(string roomId, [FromServices] RoomClosureService closure)
    {
        var result = await closure.CloseAsync(roomId);

        return result.ToActionResult(HttpContext);
    }


}

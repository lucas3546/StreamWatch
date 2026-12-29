using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StreamWatch.Api.Infraestructure.Extensions;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using StreamWatch.Application.Responses;
using Swashbuckle.AspNetCore.Annotations;

namespace StreamWatch.Api.Controllers.v1;

[ApiController]
[Route("v1/[controller]/")]
public class AccountStorageController : ControllerBase
{
    private readonly IAccountStorageService _accountStorage;

    public AccountStorageController(IAccountStorageService accountStorage)
    {
        _accountStorage = accountStorage;
    }

    [HttpPost("prepare-upload")]
    [Authorize]
    [ProducesResponseType(typeof(GetPresignedUrlResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [SwaggerOperation(
        Summary = "Prepare a video upload within the account quota including subtitles",
        Description = "Generate presigned url to upload files on S3 Bucket, NOTE: This don't work when the storage is set to Local"
    )]
    public async Task<ActionResult<GetPresignedUrlResponse>> PrepareUpload(
        GetPresignedUrlRequest request
    )
    {
        var response = await _accountStorage.GetPresignedUrl(request);

        return response.ToActionResult(HttpContext);
    }

    [HttpPost("set-uploaded")]
    [SwaggerOperation(Summary = "Finalize an owned pending video before attaching subtitles")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> SetFileUploaded(SetMediaFileUploadedRequest request)
    {
        var response = await _accountStorage.SetMediaFileUploaded(request);

        return response.ToActionResult(HttpContext);
    }

    [HttpGet("overview")]
    [Authorize]
    [ProducesResponseType(typeof(GetStorageOverviewResponse),StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [SwaggerOperation(
        Summary = "List uploaded media and attached subtitles",
        Description = "Retrieves a list of all media files stored in the current user's account storage."
    )]
    public async Task<ActionResult<GetStorageOverviewResponse>> GetStorageOverview()
    {
        var response = await _accountStorage.GetStorageOverview();

        return Ok(response);
    }

    [HttpGet("latest-media")]
    [Authorize(Policy = "Moderation")]
    public async Task<ActionResult<GetLatestMediaResponse>> GetLatestMedia(
        CancellationToken cancellationToken,
        [FromQuery, Range(0, int.MaxValue)] int offset = 0,
        [FromQuery, Range(1, 100)] int pageSize = 24)
    {
        return Ok(await _accountStorage.GetLatestMedia(offset, pageSize, cancellationToken));
    }

    [HttpGet("full-overview/{accountId}")]
    [Authorize(Policy = "Moderation")]
    [ProducesResponseType(typeof(GetUserFullStorageOverviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [SwaggerOperation(
        Summary = "List uploaded media and attached subtitles from a user",
        Description = "Retrieves a list of all media files stored from a user"
    )]
    public async Task<ActionResult<GetUserFullStorageOverviewResponse>> GetFullStorageOverviewFromUser(string accountId)
    {
        var response = await _accountStorage.GetUserFullStorageOverview(accountId);

        return Ok(response);
    }



    [HttpDelete("remove/{mediaId}")]
    [SwaggerOperation(Summary = "Remove media, its thumbnail and attached subtitles")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult> RemoveMedia(Guid mediaId)
    {
        var response = await _accountStorage.RemoveMedia(mediaId);

        return response.ToActionResult(HttpContext);
    }

    [HttpPost("upload-subtitle/{mediaId}")]
    [Authorize]
    [Consumes("multipart/form-data")]
    [SwaggerOperation(Summary = "Attach or replace the current user's video subtitle",
        Description = "One SRT, VTT, ASS or SSA file in UTF-8, UTF-16, Windows-1252 or ISO-8859-1 (5 MiB by default). Language and label are optional. Replacement preserves video expiry.")]
    [ProducesResponseType(typeof(SubtitleModel), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<SubtitleModel>> UploadSubtitle(Guid mediaId, [FromForm] UploadSubtitleRequest request)
    {
        await using var stream = request.File.OpenReadStream();
        var result = await _accountStorage.UploadSubtitleAsync(new UploadSubtitleFileRequest(
            mediaId, request.File.FileName, stream, request.File.Length, request.Language, request.Label));
        return result.ToActionResult(HttpContext);
    }

    [HttpDelete("remove-subtitle/{mediaId}")]
    [Authorize]
    [SwaggerOperation(Summary = "Remove the current user's subtitle while keeping the video")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult> RemoveSubtitle(Guid mediaId)
    {
        var result = await _accountStorage.RemoveSubtitleAsync(mediaId);
        return result.ToActionResult(HttpContext);
    }
}

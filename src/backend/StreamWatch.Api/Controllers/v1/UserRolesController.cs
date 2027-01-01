using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StreamWatch.Api.Infraestructure.Extensions;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;

namespace StreamWatch.Api.Controllers.v1;

[ApiController]
[Route("v1/user-roles")]
[Authorize(Policy = ConfigureServices.Administration)]
public class UserRolesController(
    IIdentityService accounts,
    IRealtimeMessengerService messenger,
    ILogger<UserRolesController> logger) : ControllerBase
{
    [HttpGet]
    public Task<List<ManagedAccount>> List() => accounts.ListPrivilegedAccountsAsync();

    [HttpGet("{accountId}")]
    public async Task<ActionResult<ManagedAccount>> Get(string accountId)
    {
        var account = await accounts.GetManagedAccountAsync(accountId);
        if (account is null)
            return Problem(statusCode: StatusCodes.Status404NotFound, detail: "Account not found.");

        return account;
    }

    [HttpPut("{accountId}")]
    public async Task<ActionResult<ManagedAccount>> Update(string accountId, ChangeRoleRequest request)
    {
        var result = await accounts.ChangeRoleAsync(accountId, request.Role, request.ConfirmSelfDemotion);
        if (result.IsSuccess)
        {
            try
            {
                await messenger.SendToUserAsync(accountId, "AccountRoleChanged", result.Data!.Role);
            }
            catch (Exception error)
            {
                logger.LogWarning(error, "Role saved but the live account update failed");
            }
        }

        return result.ToActionResult(HttpContext);
    }
}

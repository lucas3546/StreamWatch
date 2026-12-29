using Microsoft.AspNetCore.Mvc.Controllers;
using StreamWatch.Api.Controllers.v1;
using Microsoft.AspNetCore.Mvc;
using StreamWatch.Application.Common.Interfaces;

namespace StreamWatch.Api.Infraestructure.Middlewares;

public class BanCheckFactoryMiddleware : IMiddleware
{
    private readonly IBanCacheService _banCacheService;
    private readonly ICurrentUserService _user;
    public BanCheckFactoryMiddleware(IBanCacheService banCacheService, ICurrentUserService currentUserService)
    {
        _banCacheService = banCacheService;
        _user = currentUserService;
    }


    public async Task InvokeAsync(HttpContext context, RequestDelegate next)
    {
        var action = context.GetEndpoint()?.Metadata.GetMetadata<ControllerActionDescriptor>();
        if (action?.ControllerTypeInfo.AsType() == typeof(BanController) &&
            action.ActionName == nameof(BanController.GetBanDetails))
        {
            await next(context);
            return;
        }

        if (!await _banCacheService.IsAccountBannedAsync(_user.Id ?? "", _user.IpAddress ?? ""))
        {
            await next(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status423Locked;
        await context.Response.WriteAsJsonAsync(new ValidationProblemDetails
        {
            Status = StatusCodes.Status423Locked,
            Title = "User banned",
            Detail = "UserHasBeenBanned",
            Type = "UserBanned",
            Instance = context.Request.Path
        });
    }
}

using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Extensions.DependencyInjection;
using StreamWatch.Api.Controllers.v1;
using StreamWatch.Api.Infraestructure.Middlewares;
using StreamWatch.Api.Infraestructure.Services;
using StreamWatch.Application.Common.Interfaces;
using Xunit;

public class BanAccessTests
{
    [Theory]
    [InlineData(nameof(BanController.GetBanDetails), true)]
    [InlineData(nameof(BanController.GetBansHistoryFromUser), false)]
    [InlineData(nameof(BanController.Unban), false)]
    [InlineData(nameof(BanController.Ban), false)]
    public async Task OnlyBanDetailsActionsPassBanEnforcement(string actionName, bool allowed)
    {
        using var services = new ServiceCollection().AddLogging().BuildServiceProvider();
        var context = new DefaultHttpContext { RequestServices = services };
        context.Request.Path = "/v1/ban/get-current-ban";
        var controller = typeof(BanController);
        var method = controller.GetMethod(actionName)!;
        Assert.Equal(allowed, method.IsDefined(typeof(AllowAnonymousAttribute)));

        context.SetEndpoint(new Endpoint(null, new EndpointMetadataCollection(
            new ControllerActionDescriptor
            {
                ControllerTypeInfo = controller.GetTypeInfo(),
                ActionName = actionName
            }), actionName));

        var currentUser = new CurrentUserService(new HttpContextAccessor { HttpContext = context }, null!);
        var middleware = new BanCheckFactoryMiddleware(new BannedCache(), currentUser);
        var reachedAction = false;
        await middleware.InvokeAsync(context, _ =>
        {
            reachedAction = true;
            return Task.CompletedTask;
        });

        Assert.Equal(allowed, reachedAction);
        Assert.Equal(allowed ? StatusCodes.Status200OK : StatusCodes.Status423Locked, context.Response.StatusCode);
    }

    private sealed class BannedCache : IBanCacheService
    {
        public Task<bool> IsAccountBannedAsync(string accountId, string ipAddress) => Task.FromResult(true);

        public Task BanAccountIdAsync(string accountId) => throw new NotSupportedException();
        public Task BanIpAsync(string ipAddress) => throw new NotSupportedException();
        public Task OverwriteBannedUsersAsync(IEnumerable<(string accountId, string ipAddress)> bans) => throw new NotSupportedException();
        public Task<bool> IsIpBannedAsync(string ipAddress) => throw new NotSupportedException();
        public Task UnbanAccountIdAsync(string accountId) => throw new NotSupportedException();
        public Task UnbanIpAsync(string ipAddress) => throw new NotSupportedException();
        public Task<IEnumerable<string>> GetAllBannedAccountsAsync() => throw new NotSupportedException();
        public Task<IEnumerable<string>> GetAllBannedIpsAsync() => throw new NotSupportedException();
    }
}

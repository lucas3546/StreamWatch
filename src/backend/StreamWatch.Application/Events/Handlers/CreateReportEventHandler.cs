using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Interfaces.Events;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Events.DomainEvents;

namespace StreamWatch.Application.Events.Handlers
{
    public class CreateReportEventHandler : IEventHandler<CreateReportEvent>
    {
        private readonly IRealtimeMessengerService _realtimeMessengerService;
        private readonly IIdentityService _accounts;

        public CreateReportEventHandler(IRealtimeMessengerService realtimeMessengerService, IIdentityService accounts)
        {
            _realtimeMessengerService = realtimeMessengerService;
            _accounts = accounts;
        }
        public async Task HandleAsync(CreateReportEvent @event, CancellationToken cancellationToken = default)
        {
            var reportNotification = new ReportNotificationModel(
            @event.report.Id,
            @event.report.Details,
            @event.report.TargetId,
            @event.report.TargetType.ToString(),
            @event.report.Category.ToString(),
            @event.report.State.ToString(),
            @event.report.CreatedAt);

            var recipients = await _accounts.ListPrivilegedAccountsAsync();
            await Task.WhenAll(recipients.Select(account =>
                _realtimeMessengerService.SendToUserAsync(account.Id, "ReceiveReport", reportNotification)));
        }
    }
}
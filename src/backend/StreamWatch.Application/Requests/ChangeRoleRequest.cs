namespace StreamWatch.Application.Requests;

public record ChangeRoleRequest(string Role, bool ConfirmSelfDemotion = false);

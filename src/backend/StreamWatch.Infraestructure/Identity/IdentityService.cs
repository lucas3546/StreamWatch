using System.Data;
using Microsoft.AspNetCore.Identity;
using Npgsql;
using Microsoft.EntityFrameworkCore;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Core.Constants;
using StreamWatch.Core.Entities;
using StreamWatch.Core.Identity;
using StreamWatch.Core.Errors;
using StreamWatch.Infraestructure.Persistence;

namespace StreamWatch.Infraestructure.Identity;

public class IdentityService : IIdentityService
{
    private readonly UserManager<Account> _userManager;
    private readonly RoleManager<IdentityRole> _roleManager;
    private readonly ICurrentUserService _user;
    private readonly ApplicationDbContext _context;

    public IdentityService(UserManager<Account> userManager, RoleManager<IdentityRole> roleManager, ICurrentUserService currentUserService, ApplicationDbContext context)
    {
        _userManager = userManager;
        _roleManager = roleManager;
        _user = currentUserService;
        _context = context;
    }

    public async Task<(IEnumerable<string> errors, Account? account)> RegisterAsync(string email, string username, string password, string refreshToken)
    {
        ArgumentException.ThrowIfNullOrEmpty(_user.IpAddress);

        var account = new Account { UserName = username, Email = email, RefreshToken = refreshToken, IpAddress = _user.IpAddress };

        var result = await _userManager.CreateAsync(account, password);

        //Refactor this later
        if (!await _roleManager.RoleExistsAsync(Roles.User))
        {
            await _roleManager.CreateAsync(new IdentityRole(Roles.User));
        }

        await _userManager.AddToRoleAsync(account, Roles.User);

        return (result.Errors.Select(x => x.Code), account);
    }

    public async Task<bool> UpdateUserAsync(Account account)
    {
        var result = await _userManager.UpdateAsync(account);

        return result.Succeeded;
    }

    public async Task<(IEnumerable<string> errors, bool IsSuccess)> UpdateUsernameAsync(string currentUsername, string newUsername)
    {
        var user = await _userManager.FindByNameAsync(currentUsername);
        if (user is null) return (["UserNotFound"], false);

        var result = await _userManager.SetUserNameAsync(user, newUsername);

        return (result.Errors.Select(x => x.Code), result.Succeeded);
    }

    public async Task<(IEnumerable<string> errors, bool IsSuccess)> ChangePasswordAsync(Account account, string currentPassword, string newPassword)
    {
        var result =  await _userManager.ChangePasswordAsync(account, currentPassword, newPassword);
        
        return (result.Errors.Select(x => x.Code), result.Succeeded);
    }

    public async Task<int> CountAccountsAsync() => await _userManager.Users.CountAsync();


    public async Task<Account?> FindUserByEmailAsync(string email)
    {
        var user = await _userManager.Users.Include(o => o.ProfilePic).FirstOrDefaultAsync(x => x.Email == email);

        return user;
    }

    public async Task<Account?> FindUserByUserNameAsync(string userName)
    {
        var user = await _userManager.Users.Include(o => o.ProfilePic).FirstOrDefaultAsync(x => x.UserName == userName);

        return user;
    }

    public async Task<Account?> FindUserByUserByIdAsync(string userId)
    {
        var user = await _userManager.Users.Include(o => o.ProfilePic).FirstOrDefaultAsync(x => x.Id == userId);

        return user;
    }

    public Task<string?> GetRoleFromUserAsync(Account account) => GetAccountRoleAsync(account.Id);

    public Task<string?> GetAccountRoleAsync(string accountId) =>
        AccountsWithRoles().Where(account => account.Id == accountId)
            .Select(account => account.Role).SingleOrDefaultAsync();

    public Task<List<ManagedAccount>> ListPrivilegedAccountsAsync() =>
        AccountsWithRoles().Where(account => account.Role == Roles.Admin || account.Role == Roles.Mod)
            .OrderBy(account => account.Role).ThenBy(account => account.UserName).ToListAsync();

    public Task<ManagedAccount?> GetManagedAccountAsync(string accountId) =>
        AccountsWithRoles().SingleOrDefaultAsync(account => account.Id == accountId);

    private IQueryable<ManagedAccount> AccountsWithRoles()
    {
        var memberships = from membership in _context.UserRoles
                          join role in _context.Roles on membership.RoleId equals role.Id
                          select new { membership.UserId, role.Name };

        return _userManager.Users.Select(account => new ManagedAccount
        {
            Id = account.Id,
            UserName = account.UserName,
            Email = account.Email,
            Role = memberships.Any(role => role.UserId == account.Id && role.Name == Roles.Admin) ? Roles.Admin :
                memberships.Any(role => role.UserId == account.Id && role.Name == Roles.Mod) ? Roles.Mod : Roles.User
        });
    }

    public async Task<Result<ManagedAccount>> ChangeRoleAsync(string accountId, string role, bool confirmSelfDemotion)
    {
        if (role != Roles.Admin && role != Roles.Mod && role != Roles.User)
            return Result<ManagedAccount>.Failure(new ValidationError("role", "Select Admin, Mod, or User."));

        // Keep membership changes together and prevent concurrent demotions from removing the last admin.
        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        try
        {
            var account = await _userManager.FindByIdAsync(accountId);
            if (account is null)
                return Result<ManagedAccount>.Failure(new NotFoundError("Account not found."));

            var currentRoles = await _userManager.GetRolesAsync(account);
            if (currentRoles.Contains(Roles.Admin) && role != Roles.Admin)
            {
                if (accountId == _user.Id && !confirmSelfDemotion)
                    return Result<ManagedAccount>.Failure(new ValidationError("confirmSelfDemotion", "Confirm that you want to remove your own admin privileges."));

                var adminCount = await AccountsWithRoles().CountAsync(user => user.Role == Roles.Admin);
                if (adminCount <= 1)
                    return Result<ManagedAccount>.Failure(new ConflictError("At least one administrator must remain."));
            }

            var rolesToRemove = currentRoles.Where(currentRole => currentRole != role).ToList();
            if (rolesToRemove.Count > 0)
            {
                var removal = await _userManager.RemoveFromRolesAsync(account, rolesToRemove);
                if (!removal.Succeeded)
                    return RoleUpdateFailure(removal);
            }

            if (!currentRoles.Contains(role))
            {
                var addition = await _userManager.AddToRoleAsync(account, role);
                if (!addition.Succeeded)
                    return RoleUpdateFailure(addition);
            }

            await transaction.CommitAsync();
            return Result<ManagedAccount>.Success(new ManagedAccount
            {
                Id = account.Id,
                UserName = account.UserName,
                Email = account.Email,
                Role = role
            });
        }
        catch (Exception error) when (
            (error as PostgresException ?? error.InnerException as PostgresException)?.SqlState
                == PostgresErrorCodes.SerializationFailure)
        {
            return Result<ManagedAccount>.Failure(new ConflictError("Roles changed concurrently. Reload the account and try again."));
        }
    }

    private static Result<ManagedAccount> RoleUpdateFailure(IdentityResult result)
    {
        if (result.Errors.Any(error => error.Code == nameof(IdentityErrorDescriber.ConcurrencyFailure)))
            return Result<ManagedAccount>.Failure(new ConflictError("The account changed concurrently. Reload it and try again."));

        var message = string.Join(" ", result.Errors.Select(error => error.Description));
        return Result<ManagedAccount>.Failure(new ValidationError("role", message));
    }

    public async Task<bool> VerifyPasswordAsync(Account account, string password)
    {
        return await _userManager.CheckPasswordAsync(account, password);
    }

    public async Task<bool> DeleteUserAsync(Account account)
    {
        var result = await _userManager.DeleteAsync(account);

        return result.Succeeded;
    }
    
    public async Task<IEnumerable<UserSearchResultModel>> SearchUsersPagedAsync(string username, int pageNumber, int pageSize)
    {
        return await _userManager.Users
            .AsNoTracking()
            .Where(u => u.UserName.Contains(username))
            .Select(u => new UserSearchResultModel(
                u.Id,
                u.UserName,
                u.ProfilePic.ThumbnailFileName
            ))
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize) 
            .ToListAsync();
    }

    

}
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using StreamWatch.Core.Entities;
using StreamWatch.Core.Errors;

namespace StreamWatch.Application.Services;

public class CategoryService(IApplicationDbContext context, IRoomRepository rooms, RoomClosureService closure,
    IRealtimeMessengerService messenger, ILogger<CategoryService> logger) : ICategoryService
{
    public Task<List<CategoryModel>> ListAsync() =>
        context.Categories.OrderBy(c => c.CreatedAt).ThenBy(c => c.Id)
            .Select(c => new CategoryModel(c.Id, c.Name, c.Id == Category.Restricted || c.NormalizedName == "NSFW")).ToListAsync();

    public Task<string?> ResolveIdAsync(string id, bool allowAll = false)
    {
        if (allowAll && id.Equals(Category.All, StringComparison.OrdinalIgnoreCase))
            return Task.FromResult<string?>(Category.All);

        // Old sidebar links used lowercase IDs, while Redis uses the original casing.
        var key = id.ToUpperInvariant();
        return context.Categories.Where(c => c.Id.ToUpper() == key)
            .Select(c => c.Id).SingleOrDefaultAsync();
    }

    public async Task<Result<List<CategoryModel>>> SaveAsync(string? id, CategoryRequest request)
    {
        var name = request.Name;
        if (name.Length is < 1 or > 40 || name.Any(char.IsControl) ||
            name.Equals(Category.All, StringComparison.OrdinalIgnoreCase))
            return Result<List<CategoryModel>>.Failure(new ValidationError("name", "Use 1–40 characters. All is reserved."));

        // Serialize catalog edits so concurrent moderators receive the same duplicate-name error.
        await using var lease = await rooms.LockAsync("categories");
        var normalized = name.ToUpperInvariant();
        if (await context.Categories.AnyAsync(c => c.NormalizedName == normalized && c.Id != id))
            return Result<List<CategoryModel>>.Failure(new ValidationError("name", "This category already exists."));

        if (id == null)
        {
            context.Categories.Add(new Category
            {
                Id = Guid.NewGuid().ToString("N"), Name = name, NormalizedName = normalized
            });
        }
        else
        {
            var category = await context.Categories.FindAsync(id);
            if (category == null) return Result<List<CategoryModel>>.Failure(new NotFoundError("Category not found."));
            category.Name = name;
            category.NormalizedName = normalized;
        }
        return await CommitAsync();
    }

    public async Task<Result<List<CategoryModel>>> DeleteAsync(string id)
    {
        await using var lease = await rooms.LockAsync("categories");
        var category = await context.Categories.FindAsync(id);
        if (category == null) return Result<List<CategoryModel>>.Failure(new NotFoundError("Category not found."));

        // Room assignments take this same lock before checking the ID and writing to Redis.
        await using var assignment = await rooms.LockCategoryAsync(id);
        await closure.CloseCategoryRoomsAsync(id);

        context.Categories.Remove(category);
        return await CommitAsync();
    }

    private async Task<Result<List<CategoryModel>>> CommitAsync()
    {
        await context.SaveChangesAsync(CancellationToken.None);
        var categories = await ListAsync();
        try
        {
            await messenger.BroadcastAsync("CategoriesUpdated", categories);
        }
        catch (Exception error)
        {
            logger.LogWarning(error, "Categories saved but the live update failed");
        }
        return Result<List<CategoryModel>>.Success(categories);
    }
}

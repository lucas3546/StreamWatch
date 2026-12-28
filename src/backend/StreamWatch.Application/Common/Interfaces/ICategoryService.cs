using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;

namespace StreamWatch.Application.Common.Interfaces;

public interface ICategoryService
{
    Task<List<CategoryModel>> ListAsync();
    Task<string?> ResolveIdAsync(string id, bool allowAll = false);
    Task<Result<List<CategoryModel>>> SaveAsync(string? id, CategoryRequest request);
    Task<Result<List<CategoryModel>>> DeleteAsync(string id);
}

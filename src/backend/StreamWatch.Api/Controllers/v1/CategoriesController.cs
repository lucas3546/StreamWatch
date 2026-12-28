using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StreamWatch.Api.Infraestructure.Extensions;
using StreamWatch.Application.Common.Interfaces;
using StreamWatch.Application.Common.Models;
using StreamWatch.Application.Requests;
using Swashbuckle.AspNetCore.Annotations;

namespace StreamWatch.Api.Controllers.v1;

[ApiController]
[Route("v1/[controller]")]
[Authorize(Policy = "Moderation")]
public class CategoriesController(ICategoryService categories) : ControllerBase
{
    [HttpGet, AllowAnonymous]
    [SwaggerOperation(Description = "List room categories. Use the stable id for room assignments, filters and SignalR groups.")]
    public Task<List<CategoryModel>> List() => categories.ListAsync();

    [HttpPost]
    [SwaggerOperation(Description = "Admin or Mod. Create a unique category and return the updated list.")]
    [ProducesResponseType(typeof(ProblemDetails), 400)]
    [ProducesResponseType(typeof(List<CategoryModel>), 200)]
    public async Task<ActionResult<List<CategoryModel>>> Create(CategoryRequest request) =>
        (await categories.SaveAsync(null, request)).ToActionResult(HttpContext);

    [HttpPut("{id}")]
    [SwaggerOperation(Description = "Admin or Mod. Rename a category without changing its id.")]
    [ProducesResponseType(typeof(ProblemDetails), 400)]
    [ProducesResponseType(typeof(ProblemDetails), 404)]
    [ProducesResponseType(typeof(List<CategoryModel>), 200)]
    public async Task<ActionResult<List<CategoryModel>>> Update(string id, CategoryRequest request) =>
        (await categories.SaveAsync(id, request)).ToActionResult(HttpContext);

    [HttpDelete("{id}")]
    [SwaggerOperation(Description = "Admin or Mod. Close all rooms in the category, delete it, and return the updated list.")]
    [ProducesResponseType(typeof(ProblemDetails), 400)]
    [ProducesResponseType(typeof(ProblemDetails), 404)]
    [ProducesResponseType(typeof(List<CategoryModel>), 200)]
    public async Task<ActionResult<List<CategoryModel>>> Delete(string id) =>
        (await categories.DeleteAsync(id)).ToActionResult(HttpContext);
}

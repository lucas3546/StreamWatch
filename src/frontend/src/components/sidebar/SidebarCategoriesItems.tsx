import { NavLink } from "react-router";
import { isCategoryVisible, useCategoryVisibilityStore } from "../../stores/categoryVisibilityStore";
import { useCategoryStore } from "../../stores/categoryStore";

export default function SidebarCategoriesItems() {
  const { categories, status, load } = useCategoryStore();
  const { preferences, setVisible } = useCategoryVisibilityStore();
  return (
    <>
      {status === "loading" && <p className="px-4 py-2 text-sm" role="status">Loading categories…</p>}
      {status === "error" && (
        <button className="sidebar-link" onClick={load}>Could not load categories. Retry</button>
      )}
      {status === "ready" && !categories.length && <p className="px-4 py-2 text-sm">No categories yet</p>}
      {categories.map(category => (
        <div key={category.id} className="flex items-center gap-2 px-4">
          <input
            type="checkbox"
            className="size-4 shrink-0"
            aria-label={`Show ${category.name} on Home and Trending`}
            checked={isCategoryVisible(category, preferences)}
            onChange={event => setVisible(category.id, event.target.checked)}
          />
          <NavLink
            to={`/categories/${category.id.toLowerCase()}`}
            className="sidebar-link min-w-0 flex-1"
          >
            <span className="truncate">{category.name}</span>
          </NavLink>
        </div>
      ))}
    </>
  );
}

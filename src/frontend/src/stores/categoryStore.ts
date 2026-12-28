import { create } from "zustand";
import type { Category } from "../components/types/CategoryType";
import { getCategories } from "../services/categoryService";

interface CategoryStore {
  categories: Category[];
  status: "idle" | "loading" | "ready" | "error";
  load: () => Promise<void>;
  replace: (categories: Category[]) => void;
}

export const useCategoryStore = create<CategoryStore>((set, get) => ({
  categories: [],
  status: "idle",
  replace: categories => set({ categories, status: "ready" }),
  load: async () => {
    if (get().status === "loading") return;
    set({ status: "loading" });
    try {
      const categories = await getCategories();
      // A live update may already have superseded this request.
      if (get().status === "loading") get().replace(categories);
    } catch {
      if (get().status === "loading") set({ status: "error" });
    }
  },
}));

export function useCategoryName(id?: string) {
  return useCategoryStore(state => state.categories.find(category => category.id === id)?.name ?? "—");
}

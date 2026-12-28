import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Category } from "../components/types/CategoryType";

type Preferences = Partial<Record<string, boolean>>;

interface CategoryVisibilityStore {
  preferences: Preferences;
  setVisible: (id: string, visible: boolean) => void;
}

export function isCategoryVisible(category: Category, preferences: Preferences) {
  return preferences[category.id] ?? !category.isNsfw;
}

export const useCategoryVisibilityStore = create<CategoryVisibilityStore>()(
  persist(
    set => ({
      preferences: {},
      setVisible: (id, visible) => set(state => ({
        preferences: { ...state.preferences, [id]: visible },
      })),
    }),
    {
      name: "streamwatch-category-visibility",
      partialize: state => ({ preferences: state.preferences }),
    },
  ),
);

import type { Category } from "../components/types/CategoryType";
import { api } from "./api";

export async function getCategories() {
  return (await api.get<Category[]>("/categories")).data;
}

export async function saveCategory(name: string, id?: string) {
  const response = id
    ? await api.put<Category[]>(`/categories/${id}`, { name })
    : await api.post<Category[]>("/categories", { name });
  return response.data;
}

export async function deleteCategory(id: string) {
  return (await api.delete<Category[]>(`/categories/${id}`)).data;
}

import { api } from "./client";
import type { Category, CategoryInput } from "../types";

export const categoriesApi = {
  list: () => api.get<Category[]>("/api/categories"),
  create: (input: CategoryInput) => api.post<Category>("/api/categories", input),
  update: (id: string, input: Partial<CategoryInput>) =>
    api.put<Category>(`/api/categories/${id}`, input),
  remove: (id: string) => api.delete<void>(`/api/categories/${id}`),
};

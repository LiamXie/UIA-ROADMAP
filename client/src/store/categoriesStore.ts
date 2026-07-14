import { create } from "zustand";
import type { Category, CategoryInput } from "../types";
import { categoriesApi } from "../api/categories";

interface CategoriesState {
  categories: Category[];
  status: "loading" | "loaded" | "error";
  fetchAll: () => Promise<void>;
  createCategory: (input: CategoryInput) => Promise<void>;
  updateCategory: (id: string, input: Partial<CategoryInput>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  applyCreated: (category: Category) => void;
  applyUpdated: (category: Category) => void;
  applyDeleted: (id: string) => void;
}

function sortByOrder(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => a.order - b.order);
}

export const useCategoriesStore = create<CategoriesState>((set, get) => ({
  categories: [],
  status: "loading",

  fetchAll: async () => {
    set({ status: "loading" });
    try {
      const categories = await categoriesApi.list();
      set({ categories: sortByOrder(categories), status: "loaded" });
    } catch {
      set({ status: "error" });
    }
  },

  createCategory: async (input) => {
    const category = await categoriesApi.create(input);
    get().applyCreated(category);
  },

  updateCategory: async (id, input) => {
    const category = await categoriesApi.update(id, input);
    get().applyUpdated(category);
  },

  deleteCategory: async (id) => {
    await categoriesApi.remove(id);
    get().applyDeleted(id);
  },

  applyCreated: (category) =>
    set((state) => ({
      categories: state.categories.some((c) => c.id === category.id)
        ? state.categories
        : sortByOrder([...state.categories, category]),
    })),

  applyUpdated: (category) =>
    set((state) => ({
      categories: sortByOrder(state.categories.map((c) => (c.id === category.id ? category : c))),
    })),

  applyDeleted: (id) =>
    set((state) => ({
      categories: state.categories.filter((c) => c.id !== id),
    })),
}));

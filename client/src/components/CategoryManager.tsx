import { useMemo, useState } from "react";
import { useCategoriesStore } from "../store/categoriesStore";
import type { Category } from "../types";

type CategoryManagerProps = {
  onClose: () => void;
};

export function CategoryManager({ onClose }: CategoryManagerProps) {
  const categories = useCategoriesStore((s) => s.categories);
  const updateCategory = useCategoriesStore((s) => s.updateCategory);
  const createCategory = useCategoriesStore((s) => s.createCategory);
  const deleteCategory = useCategoriesStore((s) => s.deleteCategory);

  const sortedCategories = useMemo(() => [...categories].sort((a, b) => a.order - b.order), [categories]);
  const [newName, setNewName] = useState("");
  const [draftNames, setDraftNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(sortedCategories.map((category) => [category.id, category.name]))
  );
  const [error, setError] = useState<string | null>(null);

  async function handleAdd() {
    const name = newName.trim();
    if (!name) return;
    setError(null);
    await createCategory({ name });
    setNewName("");
  }

  async function handleRename(category: Category) {
    const name = (draftNames[category.id] ?? "").trim();
    if (!name || name === category.name) return;
    setError(null);
    await updateCategory(category.id, { name });
  }

  async function handleMove(categoryId: string, direction: -1 | 1) {
    const index = sortedCategories.findIndex((category) => category.id === categoryId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= sortedCategories.length) return;

    const current = sortedCategories[index];
    const target = sortedCategories[targetIndex];
    setError(null);
    await Promise.all([
      updateCategory(current.id, { order: target.order }),
      updateCategory(target.id, { order: current.order }),
    ]);
  }

  async function handleDelete(category: Category) {
    setError(null);
    try {
      await deleteCategory(category.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete category");
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal category-manager-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-row">
          <h2>Manage categories</h2>
          <button type="button" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="category-list">
          {sortedCategories.map((category, index) => (
            <div className="category-row" key={category.id}>
              <input
                value={draftNames[category.id] ?? category.name}
                onChange={(e) => setDraftNames((state) => ({ ...state, [category.id]: e.target.value }))}
                onBlur={() => handleRename(category)}
              />
              <div className="category-row-actions">
                <button type="button" onClick={() => handleMove(category.id, -1)} disabled={index === 0}>
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(category.id, 1)}
                  disabled={index === sortedCategories.length - 1}
                >
                  ↓
                </button>
                <button type="button" className="danger" onClick={() => handleDelete(category)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="category-add-row">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New category name"
            maxLength={60}
          />
          <button type="button" onClick={handleAdd} disabled={!newName.trim()}>
            Add
          </button>
        </div>

        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  );
}

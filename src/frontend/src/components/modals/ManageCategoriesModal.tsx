import { useState, type FormEvent } from "react";
import { useCategoryStore } from "../../stores/categoryStore";
import { deleteCategory, saveCategory } from "../../services/categoryService";
import type { Category } from "../types/CategoryType";
import type { ProblemDetails } from "../types/ProblemDetails";
import BaseModal from "./BaseModal";

export default function ManageCategoriesModal() {
  const { categories, status, replace, load } = useCategoryStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function edit(category?: Category) {
    setEditing(category?.id);
    setName(category?.name ?? "");
    setError("");
  }

  async function submit(change: () => Promise<Category[]>) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const updated = await change();
      // A later moderator edit can arrive over SignalR before this HTTP response.
      if (useCategoryStore.getState().categories === categories) replace(updated);
      edit();
    } catch (err) {
      const problem = err as ProblemDetails;
      setError(problem.detail ?? Object.values(problem.errors ?? {}).flat()[0] ?? "Could not save changes. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    const normalized = trimmed.toUpperCase();
    if (!trimmed || trimmed.length > 40 || /\p{Cc}/u.test(trimmed) || normalized === "ALL") {
      setError("Use 1–40 characters. All is reserved.");
      return;
    }
    if (categories.some(category => category.id !== editing && category.name.toUpperCase() === normalized)) {
      setError("This category already exists.");
      return;
    }
    void submit(() => saveCategory(trimmed, editing));
  }

  function remove(category: Category) {
    if (confirm(`Delete “${category.name}”? All rooms in this category will close immediately.`)) {
      void submit(() => deleteCategory(category.id));
    }
  }

  return (
    <BaseModal
      title="Manage categories"
      openButtonContent="Manage categories"
      openButtonClassname="sidebar-link text-sm"
      isOpen={open}
      setIsOpen={next => {
        if (pending) return;
        edit();
        setOpen(next);
      }}
      blurBackground
    >
      {status === "loading" && <p role="status">Loading categories…</p>}
      {status === "error" && <button onClick={load}>Could not load categories. Retry</button>}
      <form onSubmit={save} className="space-y-3 text-left">
        <label className="block text-sm">
          {editing ? "Edit category" : "New category"}
          <input
            placeholder="Category name"
            className="mt-1 w-full rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2"
            value={name}
            onChange={event => setName(event.target.value)}
            maxLength={40}
            disabled={pending}
            required
          />
        </label>
        <div className="flex gap-2">
          <button type="submit" className="rounded-lg bg-neutral-600 px-4 py-2 hover:bg-neutral-500 disabled:opacity-50"
            disabled={pending || status !== "ready"}>
            {pending ? "Saving…" : editing ? "Save changes" : "Create category"}
          </button>
          {editing && <button type="button" disabled={pending} onClick={() => edit()}>Cancel</button>}
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <ul className="max-h-[40dvh] divide-y divide-neutral-700 overflow-y-auto text-sm">
        {categories.map(category => (
          <li key={category.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1 break-words text-left">{category.name}</span>
            <button disabled={pending} aria-label={`Edit ${category.name}`} className="hover:underline" onClick={() => edit(category)}>Edit</button>
            <button disabled={pending} aria-label={`Delete ${category.name}`} className="text-red-300 hover:underline" onClick={() => remove(category)}>Delete</button>
          </li>
        ))}
      </ul>
    </BaseModal>
  );
}

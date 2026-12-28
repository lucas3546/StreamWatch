import { useCategoryStore } from "../../stores/categoryStore";

interface Props {
  value: string;
  onChange: (id: string) => void;
}

export default function CategorySelect({ value, onChange }: Props) {
  const { categories, status, load } = useCategoryStore();
  if (status === "error") {
    return <button type="button" onClick={load}>Could not load categories. Retry</button>;
  }
  return (
    <label className="block w-full text-left text-sm text-neutral-300">
      Category
      <select
        className="mt-1 w-full rounded-lg border border-neutral-600 bg-neutral-800 p-2 text-white"
        value={value}
        required
        disabled={!categories.length}
        onChange={event => onChange(event.target.value)}
      >
        {!value && <option value="" disabled>
          {status !== "ready" ? "Loading categories…" : categories.length ? "Select a category" : "No categories available"}
        </option>}
        {categories.map(category => (
          <option key={category.id} value={category.id}>{category.name}</option>
        ))}
      </select>
    </label>
  );
}

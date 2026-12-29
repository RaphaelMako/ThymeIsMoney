import type { CategoryOption } from "@/lib/categories";

const GROUPS = [
  { key: "NEEDS", label: "Needs" },
  { key: "WANTS", label: "Wants" },
  { key: "SAVINGS", label: "Savings" },
  { key: "OTHER", label: "Not in a group yet" },
] as const;

/** A dropdown of the user's categories under their groups. */
export default function CategorySelect({
  value,
  onChange,
  categories,
  className = "",
}: {
  /** Empty until something is chosen. */
  value: string;
  onChange: (id: string) => void;
  categories: CategoryOption[];
  className?: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {!value && <option value="">Choose a category…</option>}
      {GROUPS.map((g) => {
        const options = categories.filter((c) => c.group === g.key);
        return options.length > 0 ? (
          <optgroup key={g.key} label={g.label}>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </select>
  );
}

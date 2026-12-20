import type { RequestedItem } from "@proofpair/core";
import { itemLabel } from "@/lib/claims";

export function ClaimCheckboxes<T extends RequestedItem>({
  items,
  selected,
  onChange,
  allowed,
}: {
  items: readonly T[];
  selected: T[];
  onChange: (selected: T[]) => void;
  /** Items missing from this list are marked as outside the job policy. */
  allowed?: RequestedItem[];
}) {
  return (
    <div className="company-checkbox-list">
      {items.map((item) => (
        <label className={`company-checkbox ${allowed ? "request-checkbox" : ""}`} key={item}>
          <input
            type="checkbox"
            checked={selected.includes(item)}
            onChange={() =>
              onChange(selected.includes(item) ? selected.filter((s) => s !== item) : [...selected, item])
            }
          />
          <span>{itemLabel(item)}</span>
          {allowed && !allowed.includes(item) && <span className="company-outside">Outside job policy</span>}
        </label>
      ))}
    </div>
  );
}

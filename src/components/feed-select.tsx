import { feedChoices, parseFeed, type FeedLevel, type RoleSetup } from "@/lib/group/access";

const selectClass = "h-11 max-w-44 shrink-0 rounded-2xl border border-ink/15 bg-card px-2 text-sm font-bold";

export function FeedSelect({
  value,
  access,
  disabled = false,
  onChange,
}: {
  value: FeedLevel;
  access?: RoleSetup[];
  disabled?: boolean;
  onChange: (value: FeedLevel) => void;
}) {
  return (
    <select
      className={selectClass}
      aria-label="Synlig"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(parseFeed(e.target.value))}
    >
      {feedChoices(access).map((choice) => (
        <option key={choice.id} value={choice.id}>
          {choice.label}
        </option>
      ))}
    </select>
  );
}

interface Props {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
}

export default function VideoSelection({ enabled, onChange, disabled }: Props) {
  return (
    <label className="block w-full text-left text-sm text-neutral-300">
      Next video
      <select
        className="mt-1 w-full rounded-lg border border-neutral-600 bg-neutral-800 p-2 text-white disabled:opacity-60"
        disabled={disabled}
        value={enabled ? "community" : "leader"}
        onChange={(event) => onChange(event.target.value === "community")}
      >
        <option value="leader">Leader only</option>
        <option value="community">Community voting</option>
      </select>
    </label>
  );
}

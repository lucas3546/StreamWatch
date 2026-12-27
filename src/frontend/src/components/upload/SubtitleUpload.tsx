import { useState } from "react";
import { subtitleExtensions, validateSubtitle, type SubtitleSelection } from "../../utils/subtitleFile";
import formatBytes from "../../utils/byteFormatter";

interface Props {
  value: SubtitleSelection | null;
  onChange: (selection: SubtitleSelection | null) => void;
  disabled?: boolean;
}

export default function SubtitleUpload({ value, onChange, disabled }: Props) {
  const [error, setError] = useState<string | null>(null);
  return (
    <fieldset disabled={disabled} className="space-y-2 rounded-xl border border-defaultbordercolor bg-neutral-800/60 p-3 text-sm">
      <label className="block cursor-pointer rounded-lg p-2 font-semibold hover:bg-neutral-700 focus-within:outline-2 focus-within:outline-accent">
        {value ? "Replace subtitle file" : "Choose a subtitle file"}
        <input type="file" className="sr-only" accept={subtitleExtensions} onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          const message = validateSubtitle(file);
          setError(message);
          onChange(message ? null : { file, language: "", label: "" });
        }} />
      </label>
      <p className="text-xs text-neutral-400">SRT, VTT, ASS, or SSA · Up to 5 MiB</p>
      {value && <>
        <p className="break-all">{value.file.name} · {formatBytes(value.file.size)}</p>
        <button type="button" className="cursor-pointer underline" onClick={() => onChange(null)}>Clear selection</button>
        <input aria-label="Subtitle language code" placeholder="Language code (optional, e.g. en)" maxLength={35}
          className="w-full rounded bg-neutral-900 p-2" value={value.language}
          onChange={e => onChange({ ...value, language: e.target.value.trim() })} />
        <input aria-label="Subtitle label" placeholder="Label (optional, e.g. English)" maxLength={80}
          className="w-full rounded bg-neutral-900 p-2" value={value.label}
          onChange={e => onChange({ ...value, label: e.target.value })} />
      </>}
      {error && <p role="alert" className="text-red-400">{error}</p>}
    </fieldset>
  );
}

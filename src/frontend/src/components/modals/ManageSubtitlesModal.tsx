import { useState } from "react";
import { removeSubtitle, uploadSubtitle, type Subtitle } from "../../services/storageService";
import type { SubtitleSelection } from "../../utils/subtitleFile";
import formatBytes from "../../utils/byteFormatter";
import type { ProblemDetails } from "../types/ProblemDetails";
import { FieldErrorList } from "../errors/FieldErrorList";
import SubtitleUpload from "../upload/SubtitleUpload";
import BaseModal from "./BaseModal";

interface Props {
  mediaId: string;
  title: string;
  subtitle: Subtitle | null;
  onChanged: () => void;
}

export default function ManageSubtitlesModal({ mediaId, title, subtitle, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<SubtitleSelection | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ProblemDetails | null>(null);

  async function save(remove: boolean) {
    if (busy || (!remove && !selection)) return;
    if (remove && !confirm("Remove subtitles from this video?")) return;
    setBusy(true);
    setError(null);
    try {
      if (remove) await removeSubtitle(mediaId);
      else if (selection) await uploadSubtitle(mediaId, selection);
      setOpen(false);
      setSelection(null);
      onChanged();
    } catch (problem) {
      setError((problem as ProblemDetails) ?? { title: "Could not update subtitles." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <BaseModal title="Manage subtitles" isOpen={open} blurBackground
      setIsOpen={next => {
        if (busy) return;
        setSelection(null);
        setError(null);
        setOpen(next);
      }}
      openButtonClassname="shrink-0 cursor-pointer rounded-lg bg-neutral-700 px-2 py-1.5 text-xs hover:bg-neutral-600"
      openButtonContent={subtitle ? "Manage subtitles" : "Add subtitles"}
      footerButtons={<button type="button" className="primary-action" disabled={!selection || busy}
        onClick={() => save(false)}>{busy ? "Saving…" : subtitle ? "Replace" : "Add subtitles"}</button>}
    >
      <div className="space-y-3 text-sm">
        <p className="break-all">{title}</p>
        {subtitle && <div className="break-all text-neutral-300">
          <p>Current subtitle · {subtitle.fileName} · {formatBytes(subtitle.size)}</p>
          <p>{subtitle.label || subtitle.language} {subtitle.format.toUpperCase()}</p>
          <button type="button" disabled={busy} className="cursor-pointer text-red-400 underline"
            onClick={() => save(true)}>Remove subtitles</button>
        </div>}
        <SubtitleUpload value={selection} onChange={value => { setSelection(value); setError(null); }} disabled={busy} />
        <FieldErrorList errors={error?.errors ?? null} />
        {error && !error.errors && <p role="alert" className="text-red-400">{error.detail || "Could not update subtitles. Refresh and try again."}</p>}
      </div>
    </BaseModal>
  );
}

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { MdOutlineVideoFile } from "react-icons/md";

import SubtitleUpload from "./SubtitleUpload";
import type { SubtitleSelection } from "../../utils/subtitleFile";

const videoFormats = ".mp4,.avi,.mov,.webm";
const videoExtensions = videoFormats.split(",");
const videoFormatLabel = "MP4, AVI, MOV, or WebM";

interface VideoUploadProps {
  onFileSelect?: (file: File | null) => void;
  disabled?: boolean;
  finalized: boolean;
  subtitle: SubtitleSelection | null | undefined;
  onSubtitle: (value: SubtitleSelection | null | undefined) => void;
}

export function VideoUpload({ onFileSelect, disabled, finalized, subtitle, onSubtitle }: VideoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<{ file: File; url: string | null } | null>(null);
  const [previewState, setPreviewState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [error, setError] = useState<string | null>(null);
  const previewUrl = selection?.url;

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!previewUrl || previewState !== "loading") return;
    const timeout = window.setTimeout(() => setPreviewState("unavailable"), 8000);
    return () => window.clearTimeout(timeout);
  }, [previewUrl, previewState]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || disabled) return;

    onSubtitle(undefined);
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    const validationError = file.size === 0
      ? "This file is empty. Choose another video."
      : !videoExtensions.includes(extension)
        ? `Choose a video in one of these formats: ${videoFormatLabel}.`
        : null;

    setError(validationError);
    if (validationError) {
      setSelection(null);
      onFileSelect?.(null);
      return;
    }

    let url: string | null = null;
    try {
      url = URL.createObjectURL(file);
    } catch {
      // Preview availability does not determine whether storage accepts the file.
      setPreviewState("unavailable");
    }

    setSelection({ file, url });
    if (url) setPreviewState("loading");
    onFileSelect?.(file);
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept={`${videoFormats},video/webm`}
        onChange={handleFileChange}
        disabled={disabled || finalized}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || finalized}
        className="flex w-full flex-col items-center gap-2 rounded-xl border border-defaultbordercolor bg-neutral-800/60 p-4 text-center transition-colors enabled:cursor-pointer enabled:hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
      >
        {previewUrl && previewState !== "unavailable" ? (
          <video
            key={previewUrl}
            src={previewUrl}
            preload="auto"
            muted
            playsInline
            aria-hidden="true"
            onLoadedData={() => setPreviewState("ready")}
            onError={() => setPreviewState("unavailable")}
            className="pointer-events-none max-h-48 w-full rounded-lg bg-black object-contain"
          />
        ) : (
          <MdOutlineVideoFile aria-hidden="true" className="size-8 text-neutral-300" />
        )}
        {selection && (
          <span className="w-full truncate text-sm font-medium text-white" title={selection.file.name}>
            {selection.file.name}
          </span>
        )}
        <span className="text-sm font-semibold text-white">
          {selection ? "Choose a different video" : "Choose a video"}
        </span>
        {!selection && <span className="text-xs text-neutral-400">{videoFormatLabel}</span>}
      </button>
      {selection && previewState !== "ready" && (
        <p role="status" className="text-xs text-neutral-400">
          {previewState === "loading" ? "Loading preview…" : "Preview unavailable. You can still upload this file."}
        </p>
      )}
      {selection && <>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={subtitle !== undefined} disabled={disabled || finalized}
            onChange={e => onSubtitle(e.target.checked ? null : undefined)} />
          Add subtitles
        </label>
        {subtitle !== undefined && <SubtitleUpload value={subtitle} onChange={onSubtitle} disabled={disabled} />}
      </>}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </div>
  );
}

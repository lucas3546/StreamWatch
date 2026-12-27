export interface SubtitleSelection {
  file: File;
  language: string;
  label: string;
}

export const subtitleExtensions = ".srt,.vtt,.ass,.ssa";

export function validateSubtitle(file: Pick<File, "name" | "size">) {
  if (!/\.(srt|ass|ssa|vtt)$/i.test(file.name)) return "Choose an SRT, VTT, ASS, or SSA file.";
  if (!file.size) return "Choose a nonempty subtitle file.";
  if (file.size > 5 * 1024 * 1024) return "Choose a subtitle file up to 5 MiB.";
  return null;
}

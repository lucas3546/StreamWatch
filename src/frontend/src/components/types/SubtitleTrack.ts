export interface SubtitleTrack {
  url: string;
  format: "srt" | "vtt" | "ass" | "ssa";
  language: string | null;
  label: string | null;
}

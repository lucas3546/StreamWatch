import { api } from "./api";

import type { SubtitleTrack } from "../components/types/SubtitleTrack";
import type { SubtitleSelection } from "../utils/subtitleFile";

export interface Subtitle extends SubtitleTrack {
  subtitleId: string;
  fileName: string;
  size: number;
}

export interface Media {
  subtitle: Subtitle | null;
  mediaId: string;
  fileUrl: string;
  thumbnailUrl: string;
  mediaProvider: string;
  size: number;
  expiresAt: string; // o Date si lo vas a parsear
}

export interface StorageResponse {
  storageUse: number;
  medias: Media[];
}

export interface StorageOverviewResponse extends StorageResponse {
  limitUsagePerUser: number;
}

export interface GeneratePresigned {
  fileName: string;
  size: number;
}

export interface PresignedUrlResponse {
  storageProvider: string;
  url: string;
  httpVerb: string;
  headers: Record<string, string>;
  mediaId: string;
  expiresAt: string;
}

export interface SetUploadedRequest {
  mediaId: string;
}

export async function getOverview(): Promise<StorageOverviewResponse> {
  return api.get("/accountstorage/overview").then((res) => res.data);
}

export async function deleteMedia(mediaId: string): Promise<void> {
  return api
    .delete(`/accountstorage/remove/${mediaId}`)
    .then((res) => res.data);
}

export async function getFullStorageForomUser(
  accountId: string,
): Promise<StorageResponse> {
  return api
    .get(`/accountstorage/full-overview/${accountId}`)
    .then((res) => res.data);
}

export async function generatePresigned(
  data: GeneratePresigned,
): Promise<PresignedUrlResponse> {
  return api
    .post("/accountstorage/prepare-upload", data)
    .then((res) => res.data);
}

export async function setUploaded(data: SetUploadedRequest): Promise<void> {
  return api.post("/accountstorage/set-uploaded", data).then((res) => res.data);
}

export async function uploadSubtitle(mediaId: string, selection: SubtitleSelection): Promise<Subtitle> {
  const form = new FormData();
  form.append("file", selection.file);
  if (selection.language) form.append("language", selection.language);
  if (selection.label) form.append("label", selection.label);
  const response = await api.post<Subtitle>(`/accountstorage/upload-subtitle/${mediaId}`, form);
  return response.data;
}

export async function removeSubtitle(mediaId: string): Promise<void> {
  await api.delete(`/accountstorage/remove-subtitle/${mediaId}`);
}

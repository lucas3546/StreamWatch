import type { PlaylistVideoItemModel } from "./PlaylistVideoItemModel";

import type { SubtitleTrack } from "./SubtitleTrack";

export interface RoomState {
  mediaId?: string | null;
  subtitle?: SubtitleTrack | null;
  id: string;
  title: string;
  isTitleAutomatic: boolean;
  category: string;
  videoUrl: string;
  thumbnailUrl: string;
  isPublic: boolean;
  communityVoting: boolean;
  votingRound: number;
  votes: { userId: string; playlistItemId: string }[];
  videoProvider: string;
  leaderAccountId: string;
  playlistItemId: string | null;
  playbackVersion: number;
  videoRevision: number;
  isPaused: boolean;
  lastLeaderUpdateTime: number;
  currentVideoTime: number;
  playlistVideoItems: PlaylistVideoItemModel[];
  createdAt: string;
  usersCount: number;
}

export type PlaybackState = Pick<RoomState,
  "id" | "leaderAccountId" | "playlistItemId" | "playbackVersion" | "videoRevision" |
  "mediaId" | "subtitle" | "videoUrl" | "videoProvider" | "thumbnailUrl" | "currentVideoTime" |
  "lastLeaderUpdateTime" | "isPaused"
> & Partial<Pick<RoomState, "title" | "isTitleAutomatic" | "votingRound" | "votes">>;

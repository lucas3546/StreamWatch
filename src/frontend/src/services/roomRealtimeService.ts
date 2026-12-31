import type { HubConnection } from "@microsoft/signalr";

export interface AddVideoToPlaylistType {
  roomId: string;
  videoUrl: string | null;
  mediaId: string | null;
  provider: "YouTube" | "S3" | string;
}

export interface ChangeVideoFromPlaylistItemType {
  roomId: string;
  playlistItemId: string | null;
  videoRevision: number;
}

export interface BlockedRoomUser {
  accountId: string;
  userName: string;
}

export const roomRealtimeService = (connection: HubConnection) => ({
  connectToRoom: (roomId: string, previousConnectionId: string | null) =>
    connection.invoke<void>("ConnectToRoom", roomId, previousConnectionId),
  kickUser: (roomId: string, accountId: string) =>
    connection.invoke<void>("KickRoomUser", roomId, accountId),
  getBlockedUsers: (roomId: string) =>
    connection.invoke<BlockedRoomUser[]>("GetBlockedRoomUsers", roomId),
  unblockUser: (roomId: string, accountId: string) =>
    connection.invoke<void>("UnblockRoomUser", roomId, accountId),
  changeVideoFromPlaylist: (request: ChangeVideoFromPlaylistItemType) =>
    connection.invoke<boolean>("ChangeVideoRoomFromPlaylistItem", request),
  setVote: (roomId: string, votingRound: number, playlistItemId: string | null) =>
    connection.invoke<void>("SetPlaylistVote", { roomId, votingRound, playlistItemId }),
  requestTimestampToOwner: (roomId: string) =>
    connection.invoke<void>("RequestCurrentTimestampToOwner", roomId),
  async clockOffset() {
    const start = Date.now();
    const serverTime = await connection.invoke<number>("ServerTime");
    return serverTime - (start + Date.now()) / 2;
  },
});
